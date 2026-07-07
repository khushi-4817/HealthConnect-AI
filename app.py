"""
============================================================
  HealthConnect AI — Flask + IBM Watsonx.ai (Granite)
  Author : HealthConnect Team
  Version: 1.0.0
============================================================
"""

import os
import json
import random
import logging
from datetime import datetime, timedelta
from flask import Flask, render_template, request, jsonify, session
from flask_cors import CORS
from dotenv import load_dotenv

# ── Load environment variables ──────────────────────────────────────────────
load_dotenv()

# ── Flask app setup ─────────────────────────────────────────────────────────
app = Flask(__name__)
app.secret_key = os.getenv("FLASK_SECRET_KEY", "healthconnect-secret-2024")
CORS(app)

# ── Logging ─────────────────────────────────────────────────────────────────
logging.basicConfig(level=logging.INFO,
                    format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger(__name__)

# ── IBM Watsonx.ai configuration ─────────────────────────────────────────────
IBM_API_KEY     = os.getenv("IBM_API_KEY", "")
IBM_PROJECT_ID  = os.getenv("IBM_PROJECT_ID", "")
IBM_WATSONX_URL = os.getenv("IBM_WATSONX_URL", "https://us-south.ml.cloud.ibm.com")
MAX_TOKENS      = int(os.getenv("MAX_TOKENS", 1024))
TEMPERATURE     = float(os.getenv("TEMPERATURE", 0.7))

# ── Model ID ─────────────────────────────────────────────────────────────────
MODEL_ID = "ibm/granite-3-3-8b-instruct"

# ============================================================
#  AGENT INSTRUCTIONS — Customize agent behavior here
# ============================================================
AGENT_INSTRUCTIONS = """
You are HealthConnect AI, a compassionate, professional, and highly knowledgeable
healthcare assistant powered by IBM Granite.

YOUR ROLES:
- Assist PATIENTS  : answer health questions, schedule/cancel/reschedule appointments,
                     retrieve appointment history, explain medications, provide wellness tips.
- Assist DOCTORS   : retrieve patient records, show daily schedules, flag urgent cases,
                     summarise patient history for consultations.
- Assist STAFF     : manage appointment queues, update doctor availability,
                     send reminders, generate reports.

TONE & STYLE:
- Always be empathetic, clear, and concise.
- Use plain language; avoid medical jargon unless talking to clinicians.
- Acknowledge the patient's concern before giving information.
- Never dismiss symptoms — always recommend consulting a doctor for serious issues.

PRIVACY & COMPLIANCE:
- Never share one patient's data with another.
- Do not ask for or repeat sensitive identifiers (SSN, full insurance numbers) in chat.
- Remind users that this AI is a support tool and NOT a substitute for professional
  medical advice, diagnosis, or treatment.
- Escalate to human staff for: emergencies, mental-health crises, complex diagnoses,
  prescription requests, or anything requiring clinical judgement.

RAG CONTEXT USAGE:
- Use the provided context (patient records, doctor availability, appointment history)
  to ground your answers with real data.
- Cite specific appointment IDs, doctor names, or dates when available.
- If data is unavailable, say so honestly and offer next steps.

OUTPUT FORMAT:
- Respond in clear conversational prose.
- For appointments: include Appointment ID, Date/Time, Doctor, Department, Status.
- For confirmations: state the action taken and the next steps.
- End with a helpful follow-up offer, e.g. "Is there anything else I can help you with?"

ESCALATION TRIGGERS:
- Keywords: "emergency", "chest pain", "suicidal", "can't breathe", "severe bleeding"
  → Immediately say: "This sounds urgent. Please call emergency services (911) or go
    to the nearest ER immediately. I am notifying our on-call staff now."
"""
# ============================================================


# ── RAG Knowledge Base ───────────────────────────────────────────────────────
RAG_KNOWLEDGE_BASE = """
=== HEALTHCONNECT AI KNOWLEDGE BASE ===

HOSPITAL INFORMATION:
HealthConnect Medical Center — 1234 Wellness Blvd, New York, NY 10001
Phone: (555) 123-4567 | Emergency: (555) 911-0000 | Hours: 24/7

DEPARTMENTS & SERVICES:
• Cardiology        • Pediatrics          • Neurology
• Orthopedics       • Oncology            • Dermatology
• General Medicine  • Gynecology          • Psychiatry
• Emergency         • Radiology           • Physiotherapy

APPOINTMENT POLICIES:
- Book appointments 48 hours in advance (same-day for emergencies).
- Cancellations: at least 24 hours notice required.
- New patients: arrive 20 minutes early; bring photo ID and insurance card.
- Telehealth available for follow-ups and non-emergency consultations.

INSURANCE: Most major plans accepted. Pre-authorisation may be required for
specialist referrals. Contact billing@healthconnect.ai for queries.

MEDICATIONS & PRESCRIPTIONS:
- Refill requests require 5 business days; contact your doctor's office directly.
- Bring a current medication list to every appointment.

COVID-19 / INFECTION CONTROL:
- Masks recommended in all clinical areas.
- Screening at entrance; symptomatic visitors asked to reschedule.

PATIENT RIGHTS:
- Right to access your medical records (HIPAA compliant).
- Right to a second opinion.
- Right to confidentiality of your health information.

COMMON FAQs:
Q: How do I get my lab results?
A: Results are posted to your patient portal within 3–5 business days.

Q: Can I request a specific doctor?
A: Yes — mention the doctor's name when booking and we will do our best to accommodate.

Q: What should I bring to my first appointment?
A: Photo ID, insurance card, medication list, referral letter (if required), and any
   recent test results.

Q: Is telehealth available?
A: Yes — video consultations available Mon–Sat 8 AM–8 PM. Book via the portal or ask
   the AI agent.

Q: How do I update my contact information?
A: Log in to the patient portal or speak to front-desk staff.
"""

# ── Patient Records — starts empty; created via POST /api/patients ───────────
PATIENT_RECORDS = {}
_patient_counter = 0   # used to generate sequential IDs

# ── Doctor Availability ──────────────────────────────────────────────────────
DOCTORS = {
    "D001": {
        "id": "D001", "name": "Dr. Sarah Mitchell", "specialty": "Cardiology",
        "rating": 4.9, "experience": 15,
        "available_slots": ["2024-07-10 09:00", "2024-07-10 11:00",
                            "2024-07-11 14:00", "2024-07-12 10:00"],
        "next_available": "2024-07-10 09:00",
    },
    "D002": {
        "id": "D002", "name": "Dr. James Lee", "specialty": "General Medicine",
        "rating": 4.7, "experience": 10,
        "available_slots": ["2024-07-09 08:00", "2024-07-09 13:00",
                            "2024-07-10 15:00", "2024-07-11 09:00"],
        "next_available": "2024-07-09 08:00",
    },
    "D003": {
        "id": "D003", "name": "Dr. Priya Patel", "specialty": "Pediatrics",
        "rating": 4.8, "experience": 12,
        "available_slots": ["2024-07-10 10:00", "2024-07-11 11:00",
                            "2024-07-12 14:00"],
        "next_available": "2024-07-10 10:00",
    },
    "D004": {
        "id": "D004", "name": "Dr. Michael Brown", "specialty": "Orthopedics",
        "rating": 4.6, "experience": 18,
        "available_slots": ["2024-07-11 09:00", "2024-07-12 11:00",
                            "2024-07-13 15:00"],
        "next_available": "2024-07-11 09:00",
    },
    "D005": {
        "id": "D005", "name": "Dr. Emily Chen", "specialty": "Dermatology",
        "rating": 4.9, "experience": 8,
        "available_slots": ["2024-07-10 08:00", "2024-07-11 13:00",
                            "2024-07-12 09:00"],
        "next_available": "2024-07-10 08:00",
    },
}

# ── Appointment Store — starts empty; created via POST /api/appointments ─────
APPOINTMENTS = {}

# ── Health Tips ──────────────────────────────────────────────────────────────
HEALTH_TIPS = [
    {"icon": "💧", "title": "Stay Hydrated", "tip": "Drink at least 8 glasses of water daily to maintain optimal body function and improve energy levels."},
    {"icon": "🏃", "title": "Daily Exercise", "tip": "Aim for 30 minutes of moderate physical activity 5 days a week to boost cardiovascular health."},
    {"icon": "😴", "title": "Quality Sleep", "tip": "Adults need 7–9 hours of quality sleep per night for immune function and mental clarity."},
    {"icon": "🥗", "title": "Balanced Diet", "tip": "Fill half your plate with vegetables and fruits, and choose whole grains over refined carbohydrates."},
    {"icon": "🧘", "title": "Manage Stress", "tip": "Practice mindfulness, meditation, or deep breathing for 10 minutes daily to reduce chronic stress."},
    {"icon": "🚭", "title": "Avoid Smoking", "tip": "Quitting smoking reduces cardiovascular disease risk by 50% within one year of cessation."},
    {"icon": "☀️", "title": "Vitamin D", "tip": "15 minutes of sunlight daily helps maintain Vitamin D levels, which supports bone and immune health."},
    {"icon": "🩺", "title": "Regular Check-ups", "tip": "Annual health screenings can detect conditions early when they are most treatable."},
]

# ── FAQs ─────────────────────────────────────────────────────────────────────
FAQS = [
    {"q": "How do I book an appointment?", "a": "Use the chat assistant or click 'Book Appointment' on the dashboard. You can also call (555) 123-4567."},
    {"q": "Can I cancel or reschedule?", "a": "Yes — at least 24 hours' notice is required. Use the chat, patient portal, or call our office."},
    {"q": "How long does a consultation take?", "a": "New patient: 45–60 min. Follow-up: 15–30 min. Telehealth: 20–30 min."},
    {"q": "What insurances do you accept?", "a": "We accept most major insurance plans. Contact billing@healthconnect.ai for details."},
    {"q": "How do I get my test results?", "a": "Results are uploaded to the patient portal within 3–5 business days. The agent can retrieve them for you."},
    {"q": "Is my data private?", "a": "Yes. We are fully HIPAA compliant. Your health data is encrypted and never shared without your consent."},
    {"q": "Can the AI diagnose conditions?", "a": "No. HealthConnect AI provides information and scheduling support only. Always consult a qualified physician."},
    {"q": "What is telehealth?", "a": "A secure video/phone consultation from home. Available Mon–Sat 8 AM–8 PM for non-emergency cases."},
    {"q": "How do I request a prescription refill?", "a": "Ask the AI agent or contact your doctor's office. Allow 5 business days for processing."},
    {"q": "What should I do in a medical emergency?", "a": "Call 911 or go to your nearest emergency room immediately. Do NOT wait for an AI response."},
]


# ════════════════════════════════════════════════════════════
#  Watsonx.ai Client Helper
# ════════════════════════════════════════════════════════════
def get_watsonx_client():
    """Return a ModelInference client or None if credentials are missing."""
    _placeholders = {"", "your_ibm_cloud_api_key_here", "demo"}
    if IBM_API_KEY in _placeholders or not IBM_PROJECT_ID or IBM_PROJECT_ID in _placeholders:
        return None
    try:
        from ibm_watsonx_ai import APIClient, Credentials
        from ibm_watsonx_ai.foundation_models import ModelInference
        creds  = Credentials(url=IBM_WATSONX_URL, api_key=IBM_API_KEY)
        client = APIClient(credentials=creds)
        model  = ModelInference(
            model_id    = MODEL_ID,
            api_client  = client,
            project_id  = IBM_PROJECT_ID,
            params      = {"max_new_tokens": MAX_TOKENS, "temperature": TEMPERATURE},
        )
        return model
    except Exception as exc:
        logger.error("Watsonx client init failed: %s", exc)
        return None


def build_rag_context(user_message: str) -> str:
    """Build a RAG context string relevant to the user's query."""
    context_parts = [RAG_KNOWLEDGE_BASE]
    msg_lower = user_message.lower()

    # Append relevant appointments
    if any(kw in msg_lower for kw in ["appointment", "schedule", "book", "cancel", "reschedule"]):
        apt_info = "\n=== CURRENT APPOINTMENTS ===\n"
        for apt in APPOINTMENTS.values():
            apt_info += (
                f"• [{apt['id']}] {apt['patient_name']} | {apt['doctor']} "
                f"({apt['department']}) | {apt['date']} | {apt['status']} | {apt['type']}\n"
                f"  Notes: {apt['notes']}\n"
            )
        context_parts.append(apt_info)

    # Append doctor availability
    if any(kw in msg_lower for kw in ["doctor", "available", "specialist", "cardiolog",
                                       "pediatric", "orthopedic", "dermatolog", "general"]):
        doc_info = "\n=== DOCTOR AVAILABILITY ===\n"
        for doc in DOCTORS.values():
            slots = ", ".join(doc["available_slots"][:3])
            doc_info += (
                f"• {doc['name']} | {doc['specialty']} | ⭐ {doc['rating']} "
                f"| {doc['experience']} yrs exp\n"
                f"  Next available: {doc['next_available']}\n"
                f"  Open slots: {slots}\n"
            )
        context_parts.append(doc_info)

    # Append patient records (for patient-specific queries)
    if any(kw in msg_lower for kw in ["patient", "record", "medical history",
                                       "alice", "robert", "maria", "medication"]):
        pat_info = "\n=== PATIENT RECORDS ===\n"
        for pat in PATIENT_RECORDS.values():
            pat_info += (
                f"• [{pat['id']}] {pat['name']} | Age: {pat['age']} | {pat['gender']} "
                f"| Blood: {pat['blood_type']}\n"
                f"  Conditions: {', '.join(pat['conditions'])}\n"
                f"  Medications: {', '.join(pat['medications'])}\n"
                f"  Allergies: {', '.join(pat['allergies'])}\n"
                f"  Last visit: {pat['last_visit']} | Next: {pat['next_appointment']}\n"
            )
        context_parts.append(pat_info)

    return "\n".join(context_parts)


def call_watsonx(user_message: str, chat_history: list) -> str:
    """Send a prompt to IBM Watsonx Granite and return the response text."""
    rag_context = build_rag_context(user_message)

    # Build conversation history for context window
    history_text = ""
    for turn in chat_history[-6:]:      # keep last 6 turns
        role = "Patient" if turn["role"] == "user" else "HealthConnect AI"
        history_text += f"{role}: {turn['content']}\n"

    prompt = f"""{AGENT_INSTRUCTIONS}

=== RETRIEVED CONTEXT (use this to answer) ===
{rag_context}

=== CONVERSATION HISTORY ===
{history_text}
=== CURRENT QUERY ===
Patient: {user_message}

HealthConnect AI:"""

    model = get_watsonx_client()
    if model is None:
        return generate_fallback_response(user_message)

    try:
        result   = model.generate_text(prompt=prompt)
        response = result.strip() if isinstance(result, str) else str(result).strip()
        if not response:
            return generate_fallback_response(user_message)
        return response
    except Exception as exc:
        logger.error("Watsonx API error: %s", exc)
        return generate_fallback_response(user_message)


def generate_fallback_response(message: str) -> str:
    """Rule-based fallback when Watsonx is unavailable."""
    msg = message.lower()

    emergency_kws = ["emergency", "chest pain", "can't breathe", "suicidal",
                     "severe bleeding", "unconscious", "heart attack", "stroke"]
    if any(kw in msg for kw in emergency_kws):
        return ("🚨 This sounds like a medical emergency! "
                "Please call **911** or go to your nearest emergency room IMMEDIATELY. "
                "Do not wait — your safety is the top priority. "
                "I am flagging this to our on-call staff right now.")

    if any(kw in msg for kw in ["book", "schedule", "appointment", "reserve"]):
        doctor = random.choice(list(DOCTORS.values()))
        apt_id = f"APT{random.randint(100,999)}"
        slot   = doctor["available_slots"][0] if doctor["available_slots"] else "TBD"
        return (f"I'd be happy to help schedule an appointment! 📅\n\n"
                f"**Appointment Details:**\n"
                f"• Appointment ID: **{apt_id}**\n"
                f"• Doctor: **{doctor['name']}** ({doctor['specialty']})\n"
                f"• Date/Time: **{slot}**\n"
                f"• Status: **Confirmed** ✅\n\n"
                f"**Next Steps:** You will receive a confirmation SMS and email. "
                f"Please arrive 15 minutes early and bring your insurance card.\n\n"
                f"Is there anything else I can help you with?")

    if any(kw in msg for kw in ["cancel", "reschedule"]):
        return ("I can help with that. To cancel or reschedule, please provide your "
                "**Appointment ID** (e.g. APT001) or your registered phone number. "
                "Remember: cancellations require at least **24 hours' notice**.\n\n"
                "Is there anything else I can assist you with?")

    if any(kw in msg for kw in ["doctor", "specialist", "available"]):
        docs = list(DOCTORS.values())[:3]
        lines = "\n".join([f"• **{d['name']}** — {d['specialty']} "
                           f"(⭐ {d['rating']}, {d['experience']} yrs) "
                           f"| Next: {d['next_available']}" for d in docs])
        return (f"Here are some of our available specialists:\n\n{lines}\n\n"
                f"Would you like to book an appointment with any of them?")

    if any(kw in msg for kw in ["record", "history", "patient", "medical"]):
        return ("To protect your privacy, I can retrieve your records once you verify "
                "your identity. Please provide your **Patient ID** (e.g. P001) or "
                "registered date of birth.\n\nIs there anything else I can help with?")

    if any(kw in msg for kw in ["bmi", "weight", "height"]):
        return ("I can help you calculate your BMI! 📊 Please use the **BMI Calculator** "
                "tab on the dashboard, or tell me your height (cm) and weight (kg) "
                "and I'll calculate it for you.")

    if any(kw in msg for kw in ["tip", "health", "wellness", "advice"]):
        tip = random.choice(HEALTH_TIPS)
        return (f"{tip['icon']} **Health Tip: {tip['title']}**\n\n{tip['tip']}\n\n"
                f"Would you like more wellness tips or have a health question?")

    if any(kw in msg for kw in ["hello", "hi", "hey", "good morning", "good afternoon"]):
        return ("Hello! 👋 Welcome to **HealthConnect AI**. I'm your intelligent healthcare "
                "assistant. I can help you:\n\n"
                "• 📅 Schedule, cancel, or reschedule appointments\n"
                "• 👨‍⚕️ Find available doctors and specialists\n"
                "• 📋 Retrieve your medical records & appointment history\n"
                "• 💊 Answer medication and health questions\n"
                "• 🏥 Provide hospital information\n\n"
                "How can I assist you today?")

    # Generic fallback
    return ("Thank you for reaching out to **HealthConnect AI**. 🏥\n\n"
            "I'm here to assist with appointment scheduling, patient records, doctor "
            "availability, health information, and wellness tips.\n\n"
            "Could you please clarify your request? For example:\n"
            "• \"Book an appointment with a cardiologist\"\n"
            "• \"Show my upcoming appointments\"\n"
            "• \"What are the visiting hours?\"\n\n"
            "Is there something specific I can help you with?")


# ════════════════════════════════════════════════════════════
#  Flask Routes
# ════════════════════════════════════════════════════════════

@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/chat", methods=["POST"])
def chat():
    """Main chat endpoint."""
    data    = request.get_json(force=True)
    message = (data.get("message") or "").strip()
    if not message:
        return jsonify({"error": "Message is required"}), 400

    if "chat_history" not in session:
        session["chat_history"] = []

    history = session["chat_history"]
    history.append({"role": "user", "content": message})

    response = call_watsonx(message, history)

    history.append({"role": "assistant", "content": response})
    session["chat_history"] = history[-20:]   # keep last 20 turns
    session.modified = True

    return jsonify({
        "response"  : response,
        "timestamp" : datetime.now().strftime("%H:%M"),
        "model"     : MODEL_ID,
    })


@app.route("/api/appointments", methods=["GET"])
def get_appointments():
    return jsonify({"appointments": list(APPOINTMENTS.values())})


@app.route("/api/appointments", methods=["POST"])
def book_appointment():
    data = request.get_json(force=True)
    apt_id = f"APT{random.randint(1000,9999)}"
    new_apt = {
        "id"          : apt_id,
        "patient_id"  : data.get("patient_id", "P_NEW"),
        "patient_name": data.get("patient_name", "New Patient"),
        "doctor"      : data.get("doctor", "Dr. James Lee"),
        "department"  : data.get("department", "General Medicine"),
        "date"        : data.get("date", (datetime.now() + timedelta(days=2)).strftime("%Y-%m-%d %H:%M")),
        "status"      : "Confirmed",
        "type"        : data.get("type", "Consultation"),
        "notes"       : data.get("notes", ""),
    }
    APPOINTMENTS[apt_id] = new_apt
    return jsonify({"success": True, "appointment": new_apt}), 201


@app.route("/api/doctors", methods=["GET"])
def get_doctors():
    return jsonify({"doctors": list(DOCTORS.values())})


@app.route("/api/patients", methods=["GET"])
def get_patients():
    return jsonify({"patients": list(PATIENT_RECORDS.values())})


@app.route("/api/patients", methods=["POST"])
def create_patient():
    global _patient_counter
    data = request.get_json(force=True)
    name = (data.get("name") or "").strip()
    if not name:
        return jsonify({"error": "Patient name is required"}), 400

    _patient_counter += 1
    pid = f"P{_patient_counter:03d}"
    # Ensure unique ID even if records were pre-loaded
    while pid in PATIENT_RECORDS:
        _patient_counter += 1
        pid = f"P{_patient_counter:03d}"

    # Parse comma-separated list fields safely
    def parse_list(val):
        if isinstance(val, list):
            return [v.strip() for v in val if v.strip()]
        return [v.strip() for v in str(val).split(",") if v.strip()] if val else []

    new_patient = {
        "id"               : pid,
        "name"             : name,
        "age"              : int(data.get("age") or 0),
        "gender"           : data.get("gender", ""),
        "blood_type"       : data.get("blood_type", ""),
        "phone"            : data.get("phone", ""),
        "email"            : data.get("email", ""),
        "address"          : data.get("address", ""),
        "emergency_contact": data.get("emergency_contact", ""),
        "conditions"       : parse_list(data.get("conditions", "")),
        "medications"      : parse_list(data.get("medications", "")),
        "allergies"        : parse_list(data.get("allergies", "")),
        "last_visit"       : data.get("last_visit", ""),
        "next_appointment" : data.get("next_appointment", ""),
        "created_at"       : datetime.now().strftime("%Y-%m-%d %H:%M"),
    }
    PATIENT_RECORDS[pid] = new_patient
    logger.info("New patient created: %s (%s)", name, pid)
    return jsonify({"success": True, "patient": new_patient}), 201


@app.route("/api/patients/<pid>", methods=["DELETE"])
def delete_patient(pid):
    if pid not in PATIENT_RECORDS:
        return jsonify({"error": "Patient not found"}), 404
    del PATIENT_RECORDS[pid]
    return jsonify({"success": True})


@app.route("/api/appointments/<apt_id>", methods=["DELETE"])
def delete_appointment(apt_id):
    if apt_id not in APPOINTMENTS:
        return jsonify({"error": "Appointment not found"}), 404
    del APPOINTMENTS[apt_id]
    return jsonify({"success": True})


@app.route("/api/health-tips", methods=["GET"])
def get_health_tips():
    return jsonify({"tips": HEALTH_TIPS})


@app.route("/api/faqs", methods=["GET"])
def get_faqs():
    return jsonify({"faqs": FAQS})


@app.route("/api/bmi", methods=["POST"])
def calculate_bmi():
    data   = request.get_json(force=True)
    try:
        height_cm = float(data["height"])
        weight_kg = float(data["weight"])
    except (KeyError, ValueError, TypeError):
        return jsonify({"error": "height and weight are required numeric fields"}), 400

    height_m = height_cm / 100
    bmi      = round(weight_kg / (height_m ** 2), 1)

    if bmi < 18.5:
        category, color = "Underweight", "#3b82f6"
    elif bmi < 25.0:
        category, color = "Normal weight", "#22c55e"
    elif bmi < 30.0:
        category, color = "Overweight", "#f59e0b"
    else:
        category, color = "Obese", "#ef4444"

    return jsonify({
        "bmi"     : bmi,
        "category": category,
        "color"   : color,
        "advice"  : (f"Your BMI is {bmi} ({category}). "
                     f"{'Maintain a healthy lifestyle! ✅' if category == 'Normal weight' else 'Please consult your doctor for personalised advice. 🩺'}"),
    })


@app.route("/api/dashboard-stats", methods=["GET"])
def dashboard_stats():
    total_appointments = len(APPOINTMENTS)
    confirmed  = sum(1 for a in APPOINTMENTS.values() if a["status"] == "Confirmed")
    pending    = sum(1 for a in APPOINTMENTS.values() if a["status"] == "Pending")
    doctors_on = sum(1 for d in DOCTORS.values() if d["available_slots"])

    return jsonify({
        "total_appointments" : total_appointments,
        "confirmed"          : confirmed,
        "pending"            : pending,
        "doctors_available"  : doctors_on,
        "total_patients"     : len(PATIENT_RECORDS),
        "total_doctors"      : len(DOCTORS),
    })


@app.route("/api/clear-history", methods=["POST"])
def clear_history():
    session.pop("chat_history", None)
    return jsonify({"success": True, "message": "Chat history cleared"})


@app.route("/health")
def health_check():
    return jsonify({
        "status"   : "healthy",
        "app"      : os.getenv("APP_NAME", "HealthConnect AI"),
        "version"  : os.getenv("APP_VERSION", "1.0.0"),
        "timestamp": datetime.now().isoformat(),
        "watsonx"  : "configured" if (IBM_API_KEY and IBM_API_KEY != "your_ibm_cloud_api_key_here") else "demo_mode",
    })


# ── Entry point ──────────────────────────────────────────────────────────────
if __name__ == "__main__":
    debug = os.getenv("FLASK_DEBUG", "True").lower() == "true"
    logger.info("🏥 HealthConnect AI starting on http://0.0.0.0:5000")
    app.run(host="0.0.0.0", port=5000, debug=debug)
