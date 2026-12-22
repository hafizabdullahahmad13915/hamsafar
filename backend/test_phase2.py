"""
Comprehensive test script for HumSafar Phase 2:
- Database seeding verification
- Ride creation, listing available rides, ride details
- Driver bidding & passenger accepting bid
- PIN verification & ride start
- Ride completion
"""
import sys
from fastapi.testclient import TestClient
from app.main import app
from app.database import SessionLocal, engine, Base
from app.models.user import User

def run_tests():
    print("=" * 60)
    print("Running Phase 2 Verification Tests")
    print("=" * 60)

    # Use TestClient with lifespan context
    with TestClient(app) as client:
        # 1. Verify health & docs
        health_resp = client.get("/health")
        assert health_resp.status_code == 200, f"Health check failed: {health_resp.text}"
        print(" [PASS] /health endpoint status healthy")

        # 2. Verify Database Seeding
        users_resp = client.get("/auth/users")
        assert users_resp.status_code == 200, f"Get users failed: {users_resp.text}"
        users = users_resp.json()
        print(f" [PASS] Total registered users: {len(users)}")
        
        passenger = next((u for u in users if u["phone_number"] == "03001234567"), None)
        driver = next((u for u in users if u["phone_number"] == "03007654321"), None)
        
        assert passenger is not None, "Demo passenger 'Abdullah' not found!"
        assert passenger["name"] == "Abdullah" and passenger["role"] == "passenger", f"Unexpected passenger: {passenger}"
        print(f" [PASS] Demo passenger verified: {passenger['name']} (ID: {passenger['id']}, Role: {passenger['role']})")

        assert driver is not None, "Demo driver 'Khan Driver' not found!"
        assert driver["name"] == "Khan Driver" and driver["role"] == "driver", f"Unexpected driver: {driver}"
        print(f" [PASS] Demo driver verified: {driver['name']} (ID: {driver['id']}, Role: {driver['role']})")

        passenger_id = passenger["id"]
        driver_id = driver["id"]

        # 3. Test POST /rides/ (Create new ride request)
        ride_payload = {
            "passenger_id": passenger_id,
            "pickup_location": "F-10 Markaz, Islamabad",
            "dropoff_location": "Blue Area, Islamabad",
            "initial_offer": 400.0
        }
        create_resp = client.post("/rides/", json=ride_payload)
        assert create_resp.status_code == 201, f"Create ride failed: {create_resp.text}"
        ride_data = create_resp.json()
        ride_id = ride_data["id"]
        pin_code = ride_data["pin_code"]
        assert ride_data["status"] == "REQUESTED", f"Expected REQUESTED, got {ride_data['status']}"
        assert len(pin_code) == 4 and pin_code.isdigit(), f"Invalid PIN generated: {pin_code}"
        print(f" [PASS] POST /rides/ created ride ID: {ride_id}, Status: {ride_data['status']}, PIN: {pin_code}")

        # 4. Test GET /rides/available
        avail_resp = client.get("/rides/available")
        assert avail_resp.status_code == 200, f"Available rides failed: {avail_resp.text}"
        avail_rides = avail_resp.json()
        assert any(r["id"] == ride_id for r in avail_rides), f"Created ride {ride_id} not in available list!"
        print(f" [PASS] GET /rides/available returns {len(avail_rides)} available ride(s)")

        # 5. Test POST /rides/{ride_id}/bids (Driver submits bid/counter-offer)
        bid_payload = {
            "driver_id": driver_id,
            "proposed_fare": 480.0
        }
        bid_resp = client.post(f"/rides/{ride_id}/bids", json=bid_payload)
        assert bid_resp.status_code == 201, f"Submit bid failed: {bid_resp.text}"
        bid_data = bid_resp.json()
        bid_id = bid_data["id"]
        assert bid_data["proposed_fare"] == 480.0
        assert bid_data["status"] == "PENDING"
        print(f" [PASS] POST /rides/{ride_id}/bids submitted bid ID: {bid_id}, Fare: {bid_data['proposed_fare']} PKR")

        # 6. Test GET /rides/{ride_id}/bids (Passenger views all bids)
        get_bids_resp = client.get(f"/rides/{ride_id}/bids")
        assert get_bids_resp.status_code == 200, f"Get bids failed: {get_bids_resp.text}"
        bids_list = get_bids_resp.json()
        assert len(bids_list) >= 1
        assert any(b["id"] == bid_id for b in bids_list)
        print(f" [PASS] GET /rides/{ride_id}/bids retrieved {len(bids_list)} bid(s)")

        # Verify ride status transitioned to BIDDING
        ride_check = client.get(f"/rides/{ride_id}").json()
        assert ride_check["status"] == "BIDDING", f"Expected BIDDING, got {ride_check['status']}"
        print(" [PASS] Ride status automatically updated to 'BIDDING'")

        # 7. Test POST /bids/{bid_id}/accept (Passenger accepts bid)
        accept_resp = client.post(f"/bids/{bid_id}/accept")
        assert accept_resp.status_code == 200, f"Accept bid failed: {accept_resp.text}"
        accepted_ride = accept_resp.json()
        assert accepted_ride["status"] == "ACCEPTED"
        assert accepted_ride["driver_id"] == driver_id
        assert accepted_ride["final_fare"] == 480.0
        print(f" [PASS] POST /bids/{bid_id}/accept -> Ride Status: {accepted_ride['status']}, Driver ID: {accepted_ride['driver_id']}, Fare: {accepted_ride['final_fare']} PKR")

        # 8. Test POST /rides/{ride_id}/start with INVALID PIN
        bad_start_resp = client.post(f"/rides/{ride_id}/start", json={"pin_code": "0000"})
        assert bad_start_resp.status_code == 400, "Should reject incorrect PIN!"
        print(" [PASS] POST /rides/{ride_id}/start rejected incorrect PIN (HTTP 400)")

        # 9. Test POST /rides/{ride_id}/start with CORRECT PIN
        start_resp = client.post(f"/rides/{ride_id}/start", json={"pin_code": pin_code})
        assert start_resp.status_code == 200, f"Start ride failed: {start_resp.text}"
        started_ride = start_resp.json()
        assert started_ride["status"] == "ONGOING"
        print(f" [PASS] POST /rides/{ride_id}/start with PIN {pin_code} -> Ride Status: {started_ride['status']}")

        # 10. Test POST /rides/{ride_id}/complete
        complete_resp = client.post(f"/rides/{ride_id}/complete")
        assert complete_resp.status_code == 200, f"Complete ride failed: {complete_resp.text}"
        completed_ride = complete_resp.json()
        assert completed_ride["status"] == "COMPLETED"
        print(f" [PASS] POST /rides/{ride_id}/complete -> Ride Status: {completed_ride['status']}")

        # 11. Test GET /rides/{ride_id} (Fetch comprehensive details)
        detail_resp = client.get(f"/rides/{ride_id}")
        assert detail_resp.status_code == 200
        detail_data = detail_resp.json()
        assert detail_data["passenger"]["name"] == "Abdullah"
        assert detail_data["driver"]["name"] == "Khan Driver"
        assert detail_data["final_fare"] == 480.0
        assert detail_data["status"] == "COMPLETED"
        print(f" [PASS] GET /rides/{ride_id} detailed view: Passenger={detail_data['passenger']['name']}, Driver={detail_data['driver']['name']}, Fare={detail_data['final_fare']}, Status={detail_data['status']}")

        # 12. Also verify /api/v1 prefixed endpoints work identically
        v1_resp = client.get("/api/v1/rides/available")
        assert v1_resp.status_code == 200
        print(" [PASS] Dual-routing verified: /api/v1/rides/available functional")

    print("=" * 60)
    print(" ALL 12 VERIFICATION TESTS PASSED SUCCESSFULLY! ")
    print("=" * 60)

if __name__ == "__main__":
    run_tests()
