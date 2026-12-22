FROM python:3.11-slim
WORKDIR /app
COPY . /app
RUN pip install trimesh numpy
CMD ["python","tools/print_preflight.py","Printing/cyberpunk_research_lab.stl"]
