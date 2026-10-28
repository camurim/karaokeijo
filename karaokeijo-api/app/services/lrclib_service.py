from typing import Optional, Dict, Any
import logging
import httpx
from app.core.config import settings

logger = logging.getLogger("karaokeijo.lrclib")


class LRCLIBService:
    """Service to interact with the LRCLIB open-source lyrics database."""

    def __init__(self, base_url: Optional[str] = None):
        self.base_url = (base_url or settings.LRCLIB_API_URL).rstrip("/")

    async def fetch_lyrics(
        self,
        track_name: str,
        artist_name: str,
        album_name: Optional[str] = None,
        duration: Optional[float] = None,
    ) -> Optional[Dict[str, Any]]:
        """
        Fetches synced lyrics (.lrc) for a song by track and artist name.
        First tries exact match via /api/get, then falls back to /api/search.
        """
        headers = {
            "User-Agent": "Karaokeijo/1.0 (https://github.com/karaokeijo)",
        }

        async with httpx.AsyncClient(timeout=10.0, headers=headers) as client:
            # 1. Try exact match endpoint: /api/get
            params: Dict[str, Any] = {
                "track_name": track_name.strip(),
                "artist_name": artist_name.strip(),
            }
            if album_name:
                params["album_name"] = album_name.strip()
            if duration and duration > 0:
                params["duration"] = int(duration)

            try:
                response = await client.get(f"{self.base_url}/get", params=params)
                if response.status_code == 200:
                    data = response.json()
                    logger.info(f"LRCLIB: Exact match found for '{track_name}' by '{artist_name}'.")
                    return {
                        "synced_lyrics": data.get("syncedLyrics"),
                        "plain_lyrics": data.get("plainLyrics"),
                        "instrumental": data.get("instrumental", False),
                        "duration": data.get("duration"),
                        "source": "lrclib_exact",
                    }
            except Exception as e:
                logger.warning(f"LRCLIB /get failed: {e}. Trying search fallback...")

            # 2. Fallback to /api/search
            try:
                query = f"{track_name} {artist_name}".strip()
                search_response = await client.get(f"{self.base_url}/search", params={"q": query})
                if search_response.status_code == 200:
                    results = search_response.json()
                    if isinstance(results, list) and len(results) > 0:
                        # Prefer results with syncedLyrics
                        synced_match = next(
                            (r for r in results if r.get("syncedLyrics")),
                            results[0],
                        )
                        logger.info(f"LRCLIB: Search match found for '{query}'.")
                        return {
                            "synced_lyrics": synced_match.get("syncedLyrics"),
                            "plain_lyrics": synced_match.get("plainLyrics"),
                            "instrumental": synced_match.get("instrumental", False),
                            "duration": synced_match.get("duration"),
                            "source": "lrclib_search",
                        }
            except Exception as e:
                logger.error(f"LRCLIB /search failed for '{track_name}': {e}")

        return None


# Global instance
lrclib_service = LRCLIBService()
