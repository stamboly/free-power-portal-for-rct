FROM python:3.11-slim
WORKDIR /app
RUN pip install --no-cache-dir requests
COPY scripts/rct_collector.py /app/rct_collector.py
COPY vendor /app/vendor
CMD ["python3", "-u", "rct_collector.py"]
