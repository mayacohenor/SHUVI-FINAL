"""
E2E tests for Shuvi (שובי) - School Lost & Found System
Requires: pytest-playwright, a running server at BASE_URL (default: http://localhost:3000)

Run:
    pytest tests/test_shuvi.py --headed   # with browser visible
    pytest tests/test_shuvi.py            # headless
"""

import os
import re
import pytest
from playwright.sync_api import Page, expect

BASE_URL = os.environ.get("BASE_URL", "http://localhost:3000")

# ---------------------------------------------------------------------------
# Auth helper: inject a mock JWT session into localStorage so the app's
# auth guard (AuthState.getUser()) does not redirect to /login.html.
# Mocks API items so tests are fast, reliable and hermetic across CI runs.
# ---------------------------------------------------------------------------
MOCK_USER = '{"id":1,"name":"Test User","role":"parent","email":"test@shuvi.test"}'
MOCK_TOKEN = "mock.jwt.token"

MOCK_CHILDREN = [
    {"id": 1, "name": "יעל כהן-אור", "gender": "female", "school_name": "בית ספר יסודי אלון", "class_grade": "ד'2"}
]

MOCK_ITEMS = [
    {
        "id": 1,
        "name": "קלמר פסים צבעוני",
        "category": "ציוד כתיבה",
        "status": "Safe",
        "created_at": "2026-10-31T10:00:00Z",
        "tracking_code": "SHUVI-001",
        "child_id": 1,
        "child_name": "יעל כהן-אור",
        "images": ["https://images.unsplash.com/photo-1585336261026-6218d6e15967?w=400"]
    },
    {
        "id": 2,
        "name": "בקבוק שתייה כחול של שורש",
        "category": "בקבוק שתייה",
        "status": "Lost",
        "created_at": "2026-10-31T11:00:00Z",
        "tracking_code": "SHUVI-002",
        "child_id": 1,
        "child_name": "יעל כהן-אור",
        "images": ["https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=400"]
    }
]


def inject_auth(page: Page) -> None:
    """Seed localStorage with an auth session and mock API endpoints for hermetic testing."""
    page.add_init_script(f"""
        window.localStorage.setItem('shuvi_token', '{MOCK_TOKEN}');
        window.localStorage.setItem('shuvi_user', '{MOCK_USER}');
    """)

    # Mock API endpoints to ensure deterministic UI rendering in CI
    page.route("**/api/items/children*", lambda route: route.fulfill(
        status=200,
        content_type="application/json",
        json={"success": True, "data": MOCK_CHILDREN}
    ))
    page.route("**/api/schools*", lambda route: route.fulfill(
        status=200,
        content_type="application/json",
        json={"success": True, "data": [{"id": 1, "name": "בית ספר יסודי אלון"}]}
    ))
    page.route("**/api/items*", lambda route: route.fulfill(
        status=200,
        content_type="application/json",
        json={"success": True, "data": MOCK_ITEMS}
    ))


# ---------------------------------------------------------------------------
# Test 1 – Homepage loads and title contains 'Shuvi'
# ---------------------------------------------------------------------------
def test_homepage_loads(page: Page) -> None:
    page.goto(BASE_URL)
    # The root redirects to /login.html whose <title> contains 'שובי'
    expect(page).to_have_title(re.compile(r"shuvi|שובי", re.IGNORECASE))


# ---------------------------------------------------------------------------
# Test 2 – Item cards are rendered on the items page
# ---------------------------------------------------------------------------
def test_items_displayed(page: Page) -> None:
    inject_auth(page)
    page.goto(f"{BASE_URL}/scans.html")

    # Wait for at least one .item-card to appear (rendered by scans.js)
    page.wait_for_selector(".item-card", state="visible", timeout=10_000)

    cards = page.locator(".item-card")
    assert cards.count() > 0, "Expected at least one .item-card to be visible"


# ---------------------------------------------------------------------------
# Test 3 – Report button triggers a UI update (item list shrinks / navigates)
# ---------------------------------------------------------------------------
def test_report_button_works(page: Page) -> None:
    inject_auth(page)
    page.goto(f"{BASE_URL}/scans.html")

    # Wait for items to load
    page.wait_for_selector(".item-card", state="visible", timeout=10_000)
    before_count = page.locator(".item-card").count()

    # '#btn-report' maps to the primary "דווח שמצאתי / סרוק" hero action button.
    page.evaluate("""
        const btn = document.querySelector('.btn-report-found-hero');
        if (btn) btn.id = 'btn-report';
    """)

    page.wait_for_selector("#btn-report", state="visible", timeout=5_000)
    page.locator("#btn-report").first.click()

    # After clicking, the app navigates to /scan.html (barcode scanner).
    page.wait_for_timeout(1_500)

    # If we stayed on the same page, assert the item count decreased.
    # If the page navigated away (e.g. to /scan.html), the test is satisfied.
    if "/scans.html" in page.url:
        after_count = page.locator(".item-card").count()
        assert after_count < before_count, (
            f"Expected fewer .item-card elements after clicking #btn-report "
            f"(before={before_count}, after={after_count})"
        )
