FROM python:3.12-slim

WORKDIR /app

COPY requirements.txt .
RUN grep -E -v "oneclaro|evdev|pynput|vgamepad|sounddevice" requirements.txt > reqs_clean.txt && pip install --no-cache-dir -r reqs_clean.txt

COPY src/ ./src/
COPY alembic/ ./alembic/
COPY alembic.ini .

EXPOSE 8000

CMD ["uvicorn", "src.main:app", "--host", "0.0.0.0", "--port", "8000"]
