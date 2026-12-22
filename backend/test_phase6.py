"""
Phase 6 Admin & KYC Backend Verification Test
"""
from fastapi.testclient import TestClient
from app.main import app

def run_tests():
    print("=" * 60)
    print("Running Phase 6 Admin Endpoints Test")
    print("=" * 60)

    with TestClient(app) as client:
        # 1. Test /admin/stats
        resp = client.get("/admin/stats")
        assert resp.status_code == 200, f"Stats failed: {resp.text}"
        data = resp.json()
        print(f" [PASS] GET /admin/stats returned 200:")
        print(f"        - Total Platform Rides: {data['total_rides']}")
        print(f"        - Active Drivers: {data['active_drivers']}")
        print(f"        - Completed Rides: {data['completed_rides']}")
        print(f"        - Gross Revenue: PKR {data['total_revenue']}")
        print(f"        - Platform Commission (10% cut): PKR {data['platform_commission']}")
        print(f"        - Active Emergencies: {data['active_emergencies']}")
        print(f"        - Pending KYC Drivers: {data['pending_kyc_drivers']}")

        assert "total_rides" in data
        assert "active_drivers" in data
        assert "completed_rides" in data
        assert "total_revenue" in data
        assert "platform_commission" in data
        assert "active_emergencies" in data

        # 2. Test /admin/drivers
        d_resp = client.get("/admin/drivers")
        assert d_resp.status_code == 200, f"Drivers list failed: {d_resp.text}"
        drivers = d_resp.json()
        assert len(drivers) >= 2, f"Expected at least 2 drivers, got {len(drivers)}"
        print(f" [PASS] GET /admin/drivers returned {len(drivers)} drivers:")
        for d in drivers:
            print(f"        * ID {d['id']}: {d['name']} | Phone: {d['phone_number']} | Gender: {d['gender']} | Vehicle: {d.get('vehicle_type')} | Verified: {d['is_verified']}")

        # 3. Test Approve / Verify driver KYC
        # Find a pending driver or use first driver
        pending_driver = next((d for d in drivers if not d["is_verified"]), drivers[0])
        driver_id = pending_driver["id"]

        # Verify driver
        v_resp = client.patch(f"/admin/drivers/{driver_id}/verify", json={"is_verified": True})
        assert v_resp.status_code == 200, f"Verify failed: {v_resp.text}"
        updated_driver = v_resp.json()
        assert updated_driver["is_verified"] is True
        print(f" [PASS] PATCH /admin/drivers/{driver_id}/verify -> is_verified=True ({updated_driver['name']})")

        # Suspend driver
        s_resp = client.patch(f"/admin/drivers/{driver_id}/verify", json={"is_verified": False, "is_active": False})
        assert s_resp.status_code == 200, f"Suspend failed: {s_resp.text}"
        suspended_driver = s_resp.json()
        assert suspended_driver["is_verified"] is False
        print(f" [PASS] PATCH /admin/drivers/{driver_id}/verify (suspend) -> is_verified=False ({suspended_driver['name']})")

        # Test suspend endpoint directly
        s_resp2 = client.patch(f"/admin/drivers/{driver_id}/suspend")
        assert s_resp2.status_code == 200
        assert s_resp2.json()["is_active"] is False
        print(f" [PASS] PATCH /admin/drivers/{driver_id}/suspend -> is_active=False")

        # Restore
        client.patch(f"/admin/drivers/{driver_id}/verify", json={"is_verified": True, "is_active": True})

    print("=" * 60)
    print(" ALL PHASE 6 BACKEND TESTS PASSED SUCCESSFULLY! ")
    print("=" * 60)

if __name__ == "__main__":
    run_tests()

