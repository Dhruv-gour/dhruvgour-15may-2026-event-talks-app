import os
import re
import xml.etree.ElementTree as ET
from datetime import datetime
import urllib.parse
from flask import Flask, jsonify, render_template, request
import requests

app = Flask(__name__)

# Feed URL
FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# In-memory cache
cache = {
    "data": None,
    "last_fetched": None
}

# XML Namespace for Atom
NS = {'atom': 'http://www.w3.org/2005/Atom'}

def fetch_and_parse_feed():
    try:
        response = requests.get(FEED_URL, timeout=10)
        response.raise_for_status()
        xml_content = response.content
        
        # Parse the Atom feed
        root = ET.fromstring(xml_content)
        entries = []
        
        for entry in root.findall('atom:entry', NS):
            title = entry.find('atom:title', NS)
            title_text = title.text.strip() if title is not None and title.text else 'Unknown Date'
            
            updated = entry.find('atom:updated', NS)
            updated_text = updated.text.strip() if updated is not None and updated.text else ''
            
            # Find link
            link_elem = entry.find('atom:link[@rel="alternate"]', NS)
            if link_elem is None:
                link_elem = entry.find('atom:link', NS)
            link_url = link_elem.attrib.get('href', '') if link_elem is not None else ''
            
            content_elem = entry.find('atom:content', NS)
            content_html = content_elem.text.strip() if content_elem is not None and content_elem.text else ''
            
            # Extract notes grouped by H3 tags inside content
            # Content matches the form:
            # <h3>Feature</h3>
            # <p>Description...</p>
            # <h3>Issue</h3>
            # <p>Description...</p>
            sub_items = []
            
            # Using regex to split by h3 tags while capturing the headers
            # Find all headings and their subsequent content up to the next heading or end
            pattern = re.compile(r'<h3>(.*?)</h3>(.*?)(?=(?:<h3>|$))', re.DOTALL)
            matches = pattern.findall(content_html)
            
            for item_type, item_desc in matches:
                item_type = item_type.strip()
                item_desc = item_desc.strip()
                
                # Cleanup description formatting a bit if needed (e.g. trailing/leading spaces)
                sub_items.append({
                    'type': item_type,         # 'Feature', 'Issue', 'Change', etc.
                    'description': item_desc   # HTML snippet for description
                })
            
            # If no structured elements found, fall back to parsing paragraphs
            if not sub_items and content_html:
                # Fallback: Treat whole content as a single 'Notice' type
                sub_items.append({
                    'type': 'Notice',
                    'description': content_html
                })
                
            entries.append({
                'date': title_text,
                'updated': updated_text,
                'link': link_url,
                'items': sub_items
            })
            
        return {
            "success": True,
            "entries": entries,
            "fetched_at": datetime.now().isoformat()
        }
        
    except Exception as e:
        return {
            "success": False,
            "error": str(e),
            "fetched_at": datetime.now().isoformat()
        }

@app.route('/')
def home():
    return render_template('index.html')

@app.route('/api/releases')
def get_releases():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    
    if force_refresh or cache["data"] is None or not cache["data"].get("success"):
        result = fetch_and_parse_feed()
        if result["success"]:
            cache["data"] = result
            cache["last_fetched"] = result["fetched_at"]
        else:
            # If fetch fails, return the error details, but if we have old cached data, we can optionally fall back
            if cache["data"] is not None:
                return jsonify({
                    **cache["data"],
                    "warning": f"Failed to refresh. Serving cached version. Error: {result['error']}",
                    "cached": True
                })
            return jsonify(result), 500
            
    return jsonify({
        **cache["data"],
        "cached": True if force_refresh else False
    })

if __name__ == '__main__':
    app.run(debug=True, host='127.0.0.1', port=5000)
