"""
Test script for HumSafar Phase 5 Step 1:
- Database Models & Schemas Verification (gender, is_verified, women_safe_mode, is_emergency)
- Seed Accounts Verification (Ayesha Driver, Khan Driver, Abdullah)
- Women Safe Mode (WSM) Driver Filtering in /rides/available
- Women Safe Mode (WSM) Bid Guard (403 Forbidden for male drivers)
- Emergency SOS Endpoint (POST /rides/{ride_id}/sos & WebSocket broadcast)
"""
from fastapi.testclient import TestClient
from app.main import app

def run_tests():
    print("=" * 65)
    print("Running Phase 5 Step 1 Safety Engine Verification Tests")
    print("=" * 65)

    with TestClient(app) as client:
        # 1. Verify Seeded Demo Accounts and Schema Fields
        users_resp = client.get("/auth/users")
        assert users_resp.status_code == 200, f"Get users failed: {users_resp.text}"
        users = users_resp.json()

        abdullah = next((u for u in users if u["phone_number"] == "03001234567"), None)
        khan = next((u for u in users if u["phone_number"] == "03007654321"), None)
        ayesha = next((u for u in users if u.get("gender") == "female" or "ayesha" in u["name"].lower()), None)

        assert abdullah is not None, "Abdullah passenger missing!"
        assert khan is not None, "Khan Driver missing!"
        assert ayesha is not None, "Ayesha Driver missing!"

        # Schema & values check
        assert abdullah["gender"] == "male", f"Expected male, got {abdullah.get('gender')}"
        assert abdullah["is_verified"] is True
        print(f" [PASS] Passenger verified: {abdullah['name']} (gender={abdullah['gender']}, is_verified={abdullah['is_verified']})")

        assert khan["gender"] == "male", f"Expected male, got {khan.get('gender')}"
        assert khan["is_verified"] is True
        assert khan["role"] == "driver"
        print(f" [PASS] Male Driver verified: {khan['name']} (gender={khan['gender']}, is_verified={khan['is_verified']})")

        assert ayesha["gender"] == "female", f"Expected female, got {ayesha.get('gender')}"
        assert ayesha["is_verified"] is True
        assert ayesha["role"] == "driver"
        print(f" [PASS] Female Driver verified: {ayesha['name']} (gender={ayesha['gender']}, is_verified={ayesha['is_verified']}, phone={ayesha['phone_number']})")

        # 2. Test Ride Creation with Women Safe Mode (WSM)
        wsm_ride_payload = {
            "passenger_id": abdullah["id"],
            "pickup_location": "Beverly Centre, Blue Area",
            "dropoff_location": "F-6 Super Market, Islamabad",
            "initial_offer": 500.0,
            "women_safe_mode": True,
        }
        create_resp = client.post("/rides/", json=wsm_ride_payload)
        assert create_resp.status_code == 201, f"Failed to create WSM ride: {create_resp.text}"
        wsm_ride = create_resp.json()
        assert wsm_ride["women_safe_mode"] is True
        assert wsm_ride["is_emergency"] is False
        wsm_ride_id = wsm_ride["id"]
        print(f" [PASS] Created WSM Ride #{wsm_ride_id} (women_safe_mode={wsm_ride['women_safe_mode']})")

        # 3. Test Driver Filtering in /rides/available
        # Without driver_id or with male driver_id: WSM ride MUST NOT be visible
        avail_resp_anon = client.get("/rides/available")
        assert avail_resp_anon.status_code == 200
        anon_ride_ids = [r["id"] for r in avail_resp_anon.json()]
        assert wsm_ride_id not in anon_ride_ids, "WSM ride should NOT be returned to anonymous request!"
        print(" [PASS] GET /rides/available (anonymous) correctly hides WSM ride")

        avail_resp_male = client.get(f"/rides/available?driver_id={khan['id']}")
        assert avail_resp_male.status_code == 200
        male_ride_ids = [r["id"] for r in avail_resp_male.json()]
        assert wsm_ride_id not in male_ride_ids, "WSM ride should NOT be returned to male driver!"
        print(f" [PASS] GET /rides/available?driver_id={khan['id']} (male) correctly hides WSM ride")

        # With female driver_id: WSM ride MUST be visible
        avail_resp_female = client.get(f"/rides/available?driver_id={ayesha['id']}")
        assert avail_resp_female.status_code == 200
        female_ride_ids = [r["id"] for r in avail_resp_female.json()]
        assert wsm_ride_id in female_ride_ids, "WSM ride MUST be returned to female driver!"
        print(f" [PASS] GET /rides/available?driver_id={ayesha['id']} (female) correctly includes WSM ride")

        # 4. Test Bidding Guards on WSM Ride
        # Male driver attempts to bid on WSM ride -> HTTP 403 Forbidden
        male_bid_payload = {
            "driver_id": khan["id"],
            "proposed_fare": 550.0,
        }
        male_bid_resp = client.post(f"/rides/{wsm_ride_id}/bids", json=male_bid_payload)
        assert male_bid_resp.status_code == 403, f"Expected 403, got {male_bid_resp.status_code}: {male_bid_resp.text}"
        assert male_bid_resp.json()["detail"] == "Women Safe Mode: Only verified female drivers can bid on this trip"
        print(" [PASS] Male driver bid rejected with 403 Forbidden: 'Women Safe Mode: Only verified female drivers can bid on this trip'")

        # Female driver attempts to bid on WSM ride -> HTTP 201 Created
        female_bid_payload = {
            "driver_id": ayesha["id"],
            "proposed_fare": 520.0,
        }
        female_bid_resp = client.post(f"/rides/{wsm_ride_id}/bids", json=female_bid_payload)
        assert female_bid_resp.status_code == 201, f"Expected 201, got {female_bid_resp.status_code}: {female_bid_resp.text}"
        bid_data = female_bid_resp.json()
        print(f" [PASS] Female driver bid accepted with 201 Created (Bid ID: {bid_data['id']}, Fare: {bid_data['proposed_fare']})")

        # 5. Test Emergency SOS Endpoint & WebSocket Event Broadcast
        with client.websocket_connect(f"/ws/rides/{wsm_ride_id}") as ws:
            ws_greeting = ws.receive_json()
            assert ws_greeting["event"] == "CONNECTED"

            sos_resp = client.post(f"/rides/{wsm_ride_id}/sos")
            assert sos_resp.status_code == 200, f"SOS call failed: {sos_resp.text}"
            sos_ride = sos_resp.json()
            assert sos_ride["is_emergency"] is True
            print(f" [PASS] POST /rides/{wsm_ride_id}/sos returned 200 and set is_emergency=True")

            ws_event = ws.receive_json()
            assert ws_event["event"] == "EMERGENCY_TRIGGERED"
            assert ws_event["ride_id"] == wsm_ride_id
            assert ws_event["is_emergency"] is True
            print(f" [PASS] WebSocket received 'EMERGENCY_TRIGGERED' event for Ride #{wsm_ride_id}")

    print("=" * 65)
    print(" ALL PHASE 5 STEP 1 SAFETY ENGINE VERIFICATION TESTS PASSED! ")
    print("=" * 65)


if __name__ == "__main__":
    run_tests()
