import urllib.request
import json

BASE = 'http://localhost:8000'

def http_post(endpoint, data=None):
    url = f'{BASE}{endpoint}'
    body = json.dumps(data).encode('utf-8') if data is not None else b''
    req = urllib.request.Request(url, data=body, headers={'Content-Type': 'application/json'}, method='POST')
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read().decode('utf-8'))

def http_get(endpoint):
    url = f'{BASE}{endpoint}'
    req = urllib.request.Request(url, headers={'Content-Type': 'application/json'}, method='GET')
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read().decode('utf-8'))

def main():
    print("=" * 60)
    print("Testing Active Ride Synchronization Lifecycle")
    print("=" * 60)

    # 1. Create ride
    ride = http_post('/rides/', {
        'passenger_id': 1,
        'pickup_location': 'Blue Area, Islamabad',
        'dropoff_location': 'F-6 Super Market, Islamabad',
        'initial_offer': 550.0
    })
    ride_id = ride['id']
    pin = ride['pin_code']
    print(f" [PASS] 1. Created Ride #{ride_id} with verification PIN {pin}")

    # 2. Driver Khan submits bid
    bid = http_post(f'/rides/{ride_id}/bids', {
        'driver_id': 2,
        'proposed_fare': 600.0
    })
    bid_id = bid['id']
    print(f" [PASS] 2. Khan Driver submitted Bid #{bid_id} for PKR 600.0")

    # 3. Passenger accepts bid
    accepted_ride = http_post(f'/bids/{bid_id}/accept')
    assert accepted_ride['status'] == 'ACCEPTED'
    assert accepted_ride['driver_id'] == 2
    print(f" [PASS] 3. Passenger accepted bid. Ride #{ride_id} is ACCEPTED by Driver #{accepted_ride['driver_id']}")

    # 4. Check active ride for Driver Khan (should be ACCEPTED)
    active = http_get('/rides/active?driver_id=2')
    assert active is not None
    assert active['id'] == ride_id
    assert active['status'] == 'ACCEPTED'
    print(f" [PASS] 4. GET /rides/active?driver_id=2 -> Ride #{active['id']} (Status: {active['status']})")

    # 5. Driver verifies PIN to start trip
    started = http_post(f'/rides/{ride_id}/start', {'pin_code': pin})
    assert started['status'] == 'ONGOING'
    print(f" [PASS] 5. Driver entered PIN {pin} -> Trip started (Status: {started['status']})")

    # 6. Check active ride for Driver Khan while ONGOING
    active_ongoing = http_get('/rides/active?driver_id=2')
    assert active_ongoing is not None
    assert active_ongoing['id'] == ride_id
    assert active_ongoing['status'] == 'ONGOING'
    print(f" [PASS] 6. GET /rides/active?driver_id=2 -> Ride #{active_ongoing['id']} (Status: {active_ongoing['status']})")

    # 7. Complete ride
    completed = http_post(f'/rides/{ride_id}/complete')
    assert completed['status'] == 'COMPLETED'
    print(f" [PASS] 7. Ride completed -> Status: {completed['status']}")

    print("=" * 60)
    print(" ALL END-TO-END ACTIVE RIDE SYNC TESTS PASSED SUCCESSFULLY! ")
    print("=" * 60)

if __name__ == '__main__':
    main()
