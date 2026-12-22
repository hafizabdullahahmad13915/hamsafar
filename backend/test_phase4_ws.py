"""
WebSocket Verification Test for HumSafar Phase 4:
Tests live real-time sync via WebSocket endpoint (/ws/rides/{ride_id} & /ws/rides):
1. Passenger connects to /ws/rides/{ride_id}
2. Ping / pong heartbeat
3. Driver submits bid -> Passenger receives live 'NEW_BID' event via WebSocket
4. Passenger accepts bid -> Driver & Passenger receive live 'BID_ACCEPTED' event
5. Driver verifies PIN & starts ride -> Receive live 'PIN_VERIFIED' / 'RIDE_STARTED' event
6. Ride completion -> Receive live 'RIDE_COMPLETED' event
"""
import sys
from fastapi.testclient import TestClient
from app.main import app

def run_ws_tests():
    print("=" * 65)
    print("Running Phase 4 WebSocket Verification Tests")
    print("=" * 65)

    with TestClient(app) as client:
        # 1. Fetch demo passenger & driver
        users = client.get("/auth/users").json()
        passenger = next(u for u in users if u["role"] == "passenger")
        driver = next(u for u in users if u["role"] == "driver")

        # 2. Create a test ride
        create_resp = client.post("/rides/", json={
            "passenger_id": passenger["id"],
            "pickup_location": "F-7 Markaz, Islamabad",
            "dropoff_location": "Centaurus Mall, Islamabad",
            "initial_offer": 450.0,
        })
        assert create_resp.status_code == 201, f"Failed to create ride: {create_resp.text}"
        ride = create_resp.json()
        ride_id = ride["id"]
        pin_code = ride["pin_code"]
        print(f" [PASS] Test Ride #{ride_id} created with PIN {pin_code}")

        # 3. Connect to WebSocket /ws/rides/{ride_id}
        with client.websocket_connect(f"/ws/rides/{ride_id}") as ws_passenger:
            # Check initial CONNECTED message
            connected_msg = ws_passenger.receive_json()
            assert connected_msg.get("event") == "CONNECTED"
            assert connected_msg.get("ride_id") == ride_id
            print(f" [PASS] Passenger connected to /ws/rides/{ride_id}: {connected_msg['message']}")

            # Test heartbeat ping -> pong
            ws_passenger.send_text("ping")
            pong = ws_passenger.receive_text()
            assert pong == "pong"
            print(" [PASS] WebSocket text heartbeat (ping -> pong) verified")

            # Also connect a driver socket to the same ride room
            with client.websocket_connect(f"/ws/rides/{ride_id}") as ws_driver:
                driver_conn = ws_driver.receive_json()
                assert driver_conn.get("event") == "CONNECTED"
                print(f" [PASS] Driver connected to /ws/rides/{ride_id} room")

                # 4. Driver posts a bid via HTTP POST /rides/{ride_id}/bids
                bid_resp = client.post(f"/rides/{ride_id}/bids", json={
                    "driver_id": driver["id"],
                    "proposed_fare": 500.0,
                })
                assert bid_resp.status_code == 201
                bid_data = bid_resp.json()
                bid_id = bid_data["id"]

                # Verify Passenger receives instant NEW_BID event on WebSocket
                passenger_bid_event = ws_passenger.receive_json()
                assert passenger_bid_event.get("event") == "NEW_BID"
                assert passenger_bid_event.get("ride_id") == ride_id
                assert passenger_bid_event["bid"]["proposed_fare"] == 500.0
                print(f" [PASS] Passenger received instant 'NEW_BID' event: Fare = PKR {passenger_bid_event['bid']['proposed_fare']}")

                # 5. Passenger accepts the bid via HTTP POST /bids/{bid_id}/accept
                accept_resp = client.post(f"/bids/{bid_id}/accept")
                assert accept_resp.status_code == 200

                # Verify Passenger & Driver both receive BID_ACCEPTED on WebSocket
                passenger_accept_event = ws_passenger.receive_json()
                assert passenger_accept_event.get("event") == "BID_ACCEPTED"
                assert passenger_accept_event.get("driver_id") == driver["id"]
                assert passenger_accept_event.get("status") == "ACCEPTED"

                driver_accept_event = ws_driver.receive_json()
                # Drain any previous message if needed or check event
                assert driver_accept_event.get("event") in ["NEW_BID", "BID_ACCEPTED"]
                if driver_accept_event.get("event") == "NEW_BID":
                    driver_accept_event = ws_driver.receive_json()
                assert driver_accept_event.get("event") == "BID_ACCEPTED"
                print(f" [PASS] Passenger & Driver received live 'BID_ACCEPTED' event (Driver ID: {driver_accept_event['driver_id']})")

                # 6. Driver enters PIN to start ride via HTTP POST /rides/{ride_id}/start
                start_resp = client.post(f"/rides/{ride_id}/start", json={"pin_code": pin_code})
                assert start_resp.status_code == 200

                # Passenger receives PIN_VERIFIED / RIDE_STARTED
                p_event1 = ws_passenger.receive_json()
                assert p_event1.get("event") in ["PIN_VERIFIED", "RIDE_STARTED"]
                assert p_event1.get("status") == "ONGOING"
                print(f" [PASS] Passenger received instant '{p_event1['event']}' event: Status = {p_event1['status']}")

                # 7. Driver completes ride via HTTP POST /rides/{ride_id}/complete
                complete_resp = client.post(f"/rides/{ride_id}/complete")
                assert complete_resp.status_code == 200

                # Drain p_event2 (RIDE_STARTED if PIN_VERIFIED was first)
                if p_event1.get("event") == "PIN_VERIFIED":
                    ws_passenger.receive_json()  # RIDE_STARTED

                p_complete_event = ws_passenger.receive_json()
                assert p_complete_event.get("event") == "RIDE_COMPLETED"
                assert p_complete_event.get("status") == "COMPLETED"
                print(f" [PASS] Live 'RIDE_COMPLETED' event received over WebSocket")

        # 8. Test Global Dispatch Feed /ws/rides
        with client.websocket_connect("/ws/rides") as ws_global:
            global_conn = ws_global.receive_json()
            assert global_conn.get("event") == "CONNECTED"
            print(f" [PASS] Connected to Global Dispatch channel: {global_conn['message']}")

    print("=" * 65)
    print(" ALL WEBSOCKET INTEGRATION TESTS PASSED SUCCESSFULLY! ")
    print("=" * 65)

if __name__ == "__main__":
    run_ws_tests()
