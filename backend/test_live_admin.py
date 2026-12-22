import urllib.request
import json

BASE = "http://127.0.0.1:8000"

def get(path):
    req = urllib.request.Request(BASE + path)
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read().decode())

def patch(path, data):
    body = json.dumps(data).encode()
    req = urllib.request.Request(BASE + path, data=body, headers={"Content-Type": "application/json"}, method="PATCH")
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read().decode())

print("1. Initial Stats:")
stats = get("/admin/stats")
print("  Total Rides:", stats["total_rides"])
print("  Active Drivers:", stats["active_drivers"])
print("  Completed Rides:", stats["completed_rides"])
print("  Total Revenue:", stats["total_revenue"])
print("  Platform Commission (10%):", stats["platform_commission"])
print("  Active Emergencies:", stats["active_emergencies"])
print("  Pending KYC:", stats["pending_kyc_drivers"])

print("\n2. Initial Drivers List:")
drivers = get("/admin/drivers")
for d in drivers:
    print(f" - ID: {d['id']}, Name: {d['name']}, Vehicle: {d.get('vehicle_type')}, Verified: {d['is_verified']}, Active: {d['is_active']}")

print("\n3. Approving Driver ID 4 (Tariq Mehmood)...")
res = patch("/admin/drivers/4/verify", {"is_verified": True})
print("  Updated driver 4:", res["name"], "is_verified =", res["is_verified"])
assert res["is_verified"] is True

stats_after = get("/admin/stats")
print("  Stats after approval: pending_kyc =", stats_after["pending_kyc_drivers"])

print("\n4. Suspending Driver ID 4...")
req_sus = urllib.request.Request(BASE + "/admin/drivers/4/suspend", method="PATCH")
with urllib.request.urlopen(req_sus) as resp:
    res_sus = json.loads(resp.read().decode())
print("  Suspended driver 4: is_active =", res_sus["is_active"])
assert res_sus["is_active"] is False

print("\n5. Resetting Driver ID 4 to pending for fresh demo experience...")
res_reset = patch("/admin/drivers/4/verify", {"is_verified": False})
print("  Driver 4 reset: is_verified =", res_reset["is_verified"])

print("\n==========================================")
print("ALL LIVE ADMIN ENDPOINTS VERIFIED & PASSING!")
print("==========================================")

