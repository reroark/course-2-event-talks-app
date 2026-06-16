import os
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template, request
import requests

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/releases")
def get_releases():
    try:
        # Fetch the feed
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        }
        response = requests.get(FEED_URL, headers=headers, timeout=15)
        response.raise_for_status()
        
        # Parse XML
        root = ET.fromstring(response.content)
        
        # Atom Namespace mapping
        ns = {"atom": "http://www.w3.org/2005/Atom"}
        
        entries = []
        for entry_node in root.findall("atom:entry", ns):
            title_node = entry_node.find("atom:title", ns)
            id_node = entry_node.find("atom:id", ns)
            updated_node = entry_node.find("atom:updated", ns)
            link_node = entry_node.find("atom:link[@rel='alternate']", ns)
            content_node = entry_node.find("atom:content", ns)
            
            title = title_node.text if title_node is not None else ""
            entry_id = id_node.text if id_node is not None else ""
            updated = updated_node.text if updated_node is not None else ""
            link = link_node.attrib.get("href", "") if link_node is not None else ""
            content = content_node.text if content_node is not None else ""
            
            entries.append({
                "id": entry_id,
                "title": title,
                "updated": updated,
                "link": link,
                "content": content
            })
            
        return jsonify({
            "status": "success",
            "releases": entries
        })
        
    except Exception as e:
        return jsonify({
            "status": "error",
            "message": str(e)
        }), 500

if __name__ == "__main__":
    # In development, run on port 5000
    app.run(host="0.0.0.0", port=5000, debug=True)
