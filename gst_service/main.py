from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import requests
import random
import json
import base64
import uuid

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory session store
SESSIONS = {}

class VerifyRequest(BaseModel):
    session_id: str
    gstin: str
    captcha: str

@app.get("/api/gst/captcha")
def get_captcha():
    session_id = str(uuid.uuid4())
    session = requests.Session()
    
    # Initialize session
    try:
        # Note: Replace example.com with the actual target URL
        session.get("https://services.gst.gov.in/services/searchtp")
        
        # Fetch captcha
        captcha_response = session.get(
            f"https://services.gst.gov.in/services/captcha?rnd={random.random()}"
        )
        
        if captcha_response.status_code != 200:
            raise HTTPException(status_code=500, detail="Failed to fetch captcha")
            
        captcha_base64 = base64.b64encode(captcha_response.content).decode('utf-8')
        
        SESSIONS[session_id] = session
        
        return {
            "session_id": session_id,
            "captcha_base64": f"data:image/png;base64,{captcha_base64}"
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/gst/verify")
def verify_gst(req: VerifyRequest):
    session = SESSIONS.get(req.session_id)
    if not session:
        raise HTTPException(status_code=400, detail="Invalid or expired session")
        
    headers = {
        # Note: Replace example.com with the actual target URL
        "Referer": "https://services.gst.gov.in/services/searchtp",
        "Content-Type": "application/json"
    }
    
    payload = {
        "gstin": req.gstin,
        "captcha": req.captcha
    }
    
    try:
        # Note: Replace example.com with the actual target URL
        response = session.post(
            "https://services.gst.gov.in/services/api/search/taxpayerDetails",
            json=payload,
            headers=headers
        )
        
        details = response.json()
    except Exception:
        raise HTTPException(status_code=500, detail="Unable to parse GST response")
        
    if details.get("errorCode") == "SWEB_9000":
        return {"status": "error", "message": "Invalid Captcha"}
    elif details.get("errorCode") or details.get("errorMsg"):
        msg = details.get("errorMsg") or details.get("message") or "Invalid GSTIN or Taxpayer Details not found."
        return {"status": "error", "message": msg}
        
    # Success on details, fetch profile
    filing_data = []
    try:
        profile_response = session.get(
            f"https://services.gst.gov.in/services/api/search/taxpayerProfileDetails?fy=2026&gstin={req.gstin}"
        )
        profile_json = profile_response.json()
        quarter_map = {"Q1": "Apr-Jun", "Q2": "Jul-Sep", "Q3": "Oct-Dec", "Q4": "Jan-Mar"}
        frequency_map = {"M": "Monthly", "Q": "Quarterly"}
        
        for row in profile_json.get("data", {}).get("response", []):
            quarter = quarter_map.get(row["quarter"], row["quarter"])
            frequency = frequency_map.get(row["preference"], row["preference"])
            filing_data.append({"quarter": quarter, "frequency": frequency})
    except Exception:
        pass
        
    # Fetch goods and services
    goods_data = {}
    try:
        goods_response = session.get(
            f"https://services.gst.gov.in/services/api/search/goodservice?gstin={req.gstin}"
        )
        if goods_response.status_code == 200:
            goods_data = goods_response.json()
    except Exception:
        pass
        
    # Clean up session
    if req.session_id in SESSIONS:
        del SESSIONS[req.session_id]
        
    return {
        "status": "success",
        "data": {
            "details": details,
            "filing_frequency": filing_data,
            "goods_services": goods_data
        }
    }
