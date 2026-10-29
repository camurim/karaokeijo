import unittest
from unittest.mock import patch, AsyncMock
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from sqlalchemy.pool import StaticPool
from app.core.database import Base, get_db
import app.api.websocket as websocket_module
from app.main import app
from app.models.models import SelectionMode, QueueStatus


class TestKaraokeijoFullAPI(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Create an in-memory SQLite database with StaticPool so all threads/sessions share the same DB
        cls.engine = create_engine(
            "sqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(cls.engine)
        cls.TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=cls.engine)

        cls._orig_ws_session = websocket_module.SessionLocal
        websocket_module.SessionLocal = cls.TestingSessionLocal

        # Override dependency get_db
        def override_get_db():
            db = cls.TestingSessionLocal()
            try:
                yield db
            finally:
                db.close()

        app.dependency_overrides[get_db] = override_get_db
        cls.client = TestClient(app)

    @classmethod
    def tearDownClass(cls):
        app.dependency_overrides.clear()
        websocket_module.SessionLocal = cls._orig_ws_session

    def test_01_admin_create_participant_with_qrcode(self):
        response = self.client.post(
            "/api/admin/participants",
            json={"name": "Alice Rock", "session_id": "alice_sess_01"},
        )
        self.assertEqual(response.status_code, 201)
        data = response.json()
        self.assertEqual(data["name"], "Alice Rock")
        self.assertTrue(data["token"])
        self.assertIn("token=", data["mobile_url"])
        self.assertTrue(data["qr_code_base64"].startswith("data:image/png;base64,"))
        self.assertTrue(data["is_active"])

    def test_02_admin_crud_tracks(self):
        # Create track
        res = self.client.post(
            "/api/admin/tracks",
            json={
                "title": "Evidências",
                "artist": "Chitãozinho & Xororó",
                "media_type": "local_audio",
                "media_path_or_url": "audios/evidencias.mp3",
                "duration": 280.0,
            },
        )
        self.assertEqual(res.status_code, 201)
        track_id = res.json()["id"]

        # List tracks
        list_res = self.client.get("/api/admin/tracks?q=Evidências")
        self.assertEqual(list_res.status_code, 200)
        self.assertGreaterEqual(len(list_res.json()), 1)

        # Get track detail
        detail_res = self.client.get(f"/api/admin/tracks/{track_id}")
        self.assertEqual(detail_res.status_code, 200)
        self.assertIn("streaming_url", detail_res.json())

        # Update track
        update_res = self.client.put(
            f"/api/admin/tracks/{track_id}",
            json={"title": "Evidências (Remastered)"},
        )
        self.assertEqual(update_res.status_code, 200)
        self.assertEqual(update_res.json()["title"], "Evidências (Remastered)")

    @patch("app.services.lrclib_service.lrclib_service.fetch_lyrics", new_callable=AsyncMock)
    def test_03_lrclib_sync(self, mock_fetch):
        mock_fetch.return_value = {
            "synced_lyrics": "[00:15.00] Chega de mentiras\n[00:18.00] De negar o meu desejo",
            "plain_lyrics": "Chega de mentiras\nDe negar o meu desejo",
            "instrumental": False,
            "duration": 280,
            "source": "lrclib_test",
        }

        # Search route
        res_search = self.client.get("/api/admin/lrclib/search?title=Evidências&artist=Chitãozinho")
        self.assertEqual(res_search.status_code, 200)
        self.assertIn("[00:15.00]", res_search.json()["synced_lyrics"])

        # Sync to track
        track = self.client.get("/api/admin/tracks?q=Evidências").json()[0]
        res_sync = self.client.post(f"/api/admin/tracks/{track['id']}/sync-lrclib")
        self.assertEqual(res_sync.status_code, 200)
        self.assertIn("[00:15.00]", res_sync.json()["lyrics_lrc"])

    def test_04_admin_settings_flow(self):
        # Read settings
        res = self.client.get("/api/admin/settings")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["selection_mode"], "random")

        # Update mode to voting
        update_res = self.client.patch("/api/admin/settings", json={"selection_mode": "voting"})
        self.assertEqual(update_res.status_code, 200)
        self.assertEqual(update_res.json()["selection_mode"], "voting")

        # Restore to random
        self.client.patch("/api/admin/settings", json={"selection_mode": "random"})

    def test_05_mobile_queue_and_player_random_mode(self):
        # 1. Create two participants
        p1 = self.client.post("/api/admin/participants", json={"name": "Cantor 1", "session_id": "c1"}).json()
        p2 = self.client.post("/api/admin/participants", json={"name": "Cantor 2", "session_id": "c2"}).json()

        # 2. Create another track
        t2 = self.client.post(
            "/api/admin/tracks",
            json={
                "title": "Fogo e Paixão",
                "artist": "Wando",
                "media_type": "youtube",
                "media_path_or_url": "https://www.youtube.com/watch?v=mock",
            },
        ).json()
        t1 = self.client.get("/api/admin/tracks?q=Evidências").json()[0]

        # 3. Add to queues via mobile
        headers_p1 = {"X-Participant-Token": p1["token"]}
        headers_p2 = {"X-Participant-Token": p2["token"]}

        q1 = self.client.post("/api/mobile/queue", json={"track_id": t1["id"]}, headers=headers_p1)
        self.assertEqual(q1.status_code, 201)

        q2 = self.client.post("/api/mobile/queue", json={"track_id": t2["id"]}, headers=headers_p2)
        self.assertEqual(q2.status_code, 201)

        # 4. Check personal queue
        my_queue = self.client.get("/api/mobile/my-queue", headers=headers_p1)
        self.assertEqual(my_queue.status_code, 200)
        self.assertEqual(len(my_queue.json()), 1)

        # 5. Next track in random mode
        self.client.patch("/api/admin/settings", json={"selection_mode": "random"})
        next_res = self.client.post("/api/player/next-track")
        self.assertEqual(next_res.status_code, 200)
        data = next_res.json()
        self.assertEqual(data["action"], "track_started")
        self.assertIn(data["current_track"]["participant"]["id"], [p1["id"], p2["id"]])

        # 6. Verify current-track
        current = self.client.get("/api/player/current-track").json()
        self.assertEqual(current["status"], "playing")

        # 7. Evaluator rates singer
        evaluator_headers = headers_p2 if data["current_track"]["participant"]["id"] == p1["id"] else headers_p1
        score_res = self.client.post(
            "/api/mobile/score",
            json={"score_value": 92.5},
            headers=evaluator_headers,
        )
        self.assertEqual(score_res.status_code, 200)
        self.assertEqual(score_res.json()["score_value"], 92.5)

        # 8. Check Leaderboard
        leaderboard = self.client.get("/api/player/leaderboard").json()
        self.assertGreaterEqual(len(leaderboard), 1)
        self.assertEqual(leaderboard[0]["rank"], 1)

    def test_06_player_voting_mode_flow(self):
        # Set settings to voting
        self.client.patch("/api/admin/settings", json={"selection_mode": "voting", "is_voting_active": False})

        # Add more tracks to queue for participants
        p1 = self.client.get("/api/admin/participants?active_only=true").json()[0]
        p2 = self.client.get("/api/admin/participants?active_only=true").json()[1]
        t1 = self.client.get("/api/admin/tracks").json()[0]

        self.client.post("/api/mobile/queue", json={"track_id": t1["id"]}, headers={"X-Participant-Token": p1["token"]})
        self.client.post("/api/mobile/queue", json={"track_id": t1["id"]}, headers={"X-Participant-Token": p2["token"]})

        # Step 1: Advance next-track -> Opens voting
        step1 = self.client.post("/api/player/next-track").json()
        self.assertEqual(step1["action"], "voting_opened")
        self.assertGreaterEqual(len(step1["options"]), 1)
        chosen_option_id = step1["options"][0]["queue_item_id"]

        # Step 2: Participants cast votes
        vote_res = self.client.post(
            "/api/mobile/vote",
            json={"queue_item_id": chosen_option_id},
            headers={"X-Participant-Token": p1["token"]},
        )
        self.assertEqual(vote_res.status_code, 200)

        # Step 3: Advance next-track -> Closes voting and starts winner track
        step2 = self.client.post("/api/player/next-track").json()
        self.assertEqual(step2["action"], "track_started")
        self.assertEqual(step2["winner"]["queue_item_id"], chosen_option_id)

    def test_07_websocket_connection(self):
        with self.client.websocket_connect("/ws") as websocket:
            data = websocket.receive_json()
            self.assertEqual(data["event"], "INITIAL_STATE")
            self.assertIn("leaderboard", data["data"])
            self.assertIn("selection_mode", data["data"])

            # Send heartbeat PING
            websocket.send_json({"type": "PING"})
            pong = websocket.receive_json()
            self.assertEqual(pong["type"], "PONG")

    def test_08_admin_get_qrcode_and_delete_participant(self):
        # Create temporary participant
        res = self.client.post(
            "/api/admin/participants",
            json={"name": "Temp Delete", "session_id": "temp_delete_sess"},
        )
        self.assertEqual(res.status_code, 201)
        p_id = res.json()["id"]

        # Get QR code for existing participant
        qr_res = self.client.get(f"/api/admin/participants/{p_id}/qrcode")
        self.assertEqual(qr_res.status_code, 200)
        self.assertEqual(qr_res.json()["id"], p_id)
        self.assertTrue(qr_res.json()["qr_code_base64"].startswith("data:image/png;base64,"))

        # Delete participant
        del_res = self.client.delete(f"/api/admin/participants/{p_id}")
        self.assertEqual(del_res.status_code, 204)

        # Confirm 404 on deleted participant
        get_res = self.client.get(f"/api/admin/participants/{p_id}/qrcode")
        self.assertEqual(get_res.status_code, 404)


if __name__ == "__main__":
    unittest.main()
