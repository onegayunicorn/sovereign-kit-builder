FROM ubuntu:22.04
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y python3 python3-pip zip && rm -rf /var/lib/apt/lists/*
RUN pip3 install requests pillow
WORKDIR /workspace
COPY . /workspace
RUN python3 tools/pipeline_ingest.py
RUN python3 -c "import json; json.load(open('Recipes/build_recipe.json'))"
RUN bash package_release.sh
CMD ["echo", "Sovereign package compilation complete."]
