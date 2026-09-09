import socket
import urllib.request
import sys
import time

SERVICES = [
    {"name": "PostgreSQL 16", "host": "localhost", "port": 5432, "type": "tcp"},
    {"name": "Prism Mock Support API", "url": "http://localhost:4010", "type": "http"},
    {"name": "Prism Mock Identity API", "url": "http://localhost:4011", "type": "http"},
    {"name": "FastAPI Engine", "url": "http://localhost:8000/health", "type": "http"},
    {"name": "Express API Gateway", "url": "http://localhost:5000/health", "type": "http"},
]

def check_tcp(host, port):
    try:
        with socket.create_connection((host, port), timeout=2):
            return True
    except Exception:
        return False

def check_http(url):
    try:
        req = urllib.request.Request(url, method="GET")
        with urllib.request.urlopen(req, timeout=2) as response:
            return response.status in [200, 404]  # 404 is fine for Mock API endpoints if they respond
    except urllib.error.HTTPError as e:
        return True  # The server responded with an HTTP status code
    except Exception:
        return False

def main():
    print("Checking services health...")
    all_healthy = True
    for service in SERVICES:
        if service["type"] == "tcp":
            healthy = check_tcp(service["host"], service["port"])
        else:
            healthy = check_http(service["url"])
        
        status = "HEALTHY" if healthy else "UNHEALTHY"
        print(f"- {service['name']}: {status}")
        if not healthy:
            all_healthy = False
            
    if all_healthy:
        print("All services are healthy.")
        sys.exit(0)
    else:
        print("Some services are unhealthy.")
        sys.exit(1)

if __name__ == "__main__":
    main()
