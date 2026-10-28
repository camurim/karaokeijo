import unittest
from datetime import datetime
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.database import Base
from app.models.models import (
    MediaType,
    QueueStatus,
    SelectionMode,
    Participant,
    Track,
    Playlist,
    PlaylistTrack,
    QueueItem,
    Score,
    SessionSetting,
    Vote,
)
from app.schemas.schemas import (
    ParticipantCreate,
    ParticipantRead,
    TrackCreate,
    TrackRead,
    ScoreCreate,
    ScoreRead,
)
from app.core.minio_client import minio_service


class TestKaraokeijoModelsAndMinio(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # In-memory SQLite for isolated testing
        cls.engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
        Base.metadata.create_all(cls.engine)
        cls.SessionLocal = sessionmaker(bind=cls.engine)

    def setUp(self):
        self.db = self.SessionLocal()

    def tearDown(self):
        self.db.close()

    def test_participant_creation_and_schemas(self):
        data = ParticipantCreate(name="Carlos Singer", session_id="sess_123456", token="tok_abc")
        part = Participant(
            name=data.name,
            session_id=data.session_id,
            token=data.token,
            is_active=True,
        )
        self.db.add(part)
        self.db.commit()
        self.db.refresh(part)

        self.assertIsNotNone(part.id)
        self.assertEqual(part.name, "Carlos Singer")

        # Pydantic schema validation
        read_schema = ParticipantRead.model_validate(part)
        self.assertEqual(read_schema.id, part.id)
        self.assertEqual(read_schema.session_id, "sess_123456")

    def test_track_and_playlist_flow(self):
        track_data = TrackCreate(
            title="Evidências",
            artist="Chitãozinho & Xororó",
            media_type=MediaType.LOCAL_AUDIO,
            media_path_or_url="tracks/evidencias.mp3",
            lyrics_lrc="[00:10.00] Quando eu digo que deixei de te amar...",
            duration=275.5,
        )
        track = Track(**track_data.model_dump())
        self.db.add(track)

        playlist = Playlist(name="Clássicos do Karaokê")
        self.db.add(playlist)
        self.db.commit()
        self.db.refresh(track)
        self.db.refresh(playlist)

        # Associating via PlaylistTrack
        pt = PlaylistTrack(playlist_id=playlist.id, track_id=track.id, order=1)
        self.db.add(pt)
        self.db.commit()

        self.db.refresh(playlist)
        self.assertEqual(len(playlist.tracks), 1)
        self.assertEqual(playlist.tracks[0].track.title, "Evidências")

    def test_queue_score_and_vote(self):
        singer = Participant(name="Cantor", session_id="s_singer")
        evaluator = Participant(name="Avaliador", session_id="s_eval")
        track = Track(
            title="Bohemian Rhapsody",
            artist="Queen",
            media_type=MediaType.LOCAL_VIDEO,
            media_path_or_url="videos/queen.mp4",
        )
        self.db.add_all([singer, evaluator, track])
        self.db.commit()

        queue_item = QueueItem(
            participant_id=singer.id,
            track_id=track.id,
            status=QueueStatus.PLAYING.value,
        )
        self.db.add(queue_item)
        self.db.commit()
        self.db.refresh(queue_item)

        # Evaluator scores the singer (85.5 / 100)
        score_data = ScoreCreate(
            queue_item_id=queue_item.id,
            participant_id=evaluator.id,
            score_value=85.5,
        )
        score = Score(**score_data.model_dump())
        self.db.add(score)

        # Evaluator votes
        vote = Vote(queue_item_id=queue_item.id, participant_id=evaluator.id)
        self.db.add(vote)
        self.db.commit()

        self.db.refresh(queue_item)
        self.assertEqual(len(queue_item.scores), 1)
        self.assertEqual(queue_item.scores[0].score_value, 85.5)
        self.assertEqual(len(queue_item.votes), 1)

    def test_session_setting(self):
        setting = SessionSetting(
            selection_mode=SelectionMode.VOTING.value,
            is_voting_active=True,
        )
        self.db.add(setting)
        self.db.commit()
        self.db.refresh(setting)

        self.assertEqual(setting.selection_mode, SelectionMode.VOTING.value)
        self.assertTrue(setting.is_voting_active)

    def test_minio_presigned_url_generation(self):
        # Audio URL
        audio_url = minio_service.get_media_presigned_url("music/song.mp3", expires_seconds=600)
        self.assertIn("audio%2Fmpeg", audio_url)
        self.assertIn("inline", audio_url)

        # Video URL
        video_url = minio_service.get_media_presigned_url("videos/clip.mp4", expires_seconds=600)
        self.assertIn("video%2Fmp4", video_url)

        # LRC Lyrics URL
        lrc_url = minio_service.get_media_presigned_url("lyrics/song.lrc", expires_seconds=600)
        self.assertIn("text%2Fplain", lrc_url)


if __name__ == "__main__":
    unittest.main()
