import os
import pytest
import requests
import uuid

BASE_URL = (
    os.environ.get("EXPO_BACKEND_URL")
    or os.environ.get("EXPO_PUBLIC_BACKEND_URL")
    or "https://local-jobs-19.preview.emergentagent.com"
).rstrip("/")


@pytest.fixture(scope="session")
def base_url():
    return BASE_URL


@pytest.fixture(scope="session")
def api_client():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


def _dev_login(api_client, base_url, email, name):
    r = api_client.post(
        f"{base_url}/api/auth/dev-login",
        json={"email": email, "name": name},
        timeout=20,
    )
    assert r.status_code == 200, f"dev-login failed: {r.status_code} {r.text}"
    return r.json()


@pytest.fixture(scope="session")
def user_a(api_client, base_url):
    suffix = uuid.uuid4().hex[:8]
    data = _dev_login(api_client, base_url, f"alice_{suffix}@needify.test", "Alice")
    return data  # {session_token, user}


@pytest.fixture(scope="session")
def user_b(api_client, base_url):
    suffix = uuid.uuid4().hex[:8]
    data = _dev_login(api_client, base_url, f"bob_{suffix}@needify.test", "Bob")
    return data


def auth_headers(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
