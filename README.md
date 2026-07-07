# 🏥 HealthConnect AI
### AI-Powered Healthcare Appointment Agent — Flask + IBM Watsonx Granite

[![Python](https://img.shields.io/badge/Python-3.10+-blue?logo=python)](https://python.org)
[![Flask](https://img.shields.io/badge/Flask-3.0-green?logo=flask)](https://flask.palletsprojects.com)
[![IBM Watsonx](https://img.shields.io/badge/IBM%20Watsonx-Granite-0f62fe?logo=ibm)](https://www.ibm.com/watsonx)
[![Bootstrap](https://img.shields.io/badge/Bootstrap-5.3-purple?logo=bootstrap)](https://getbootstrap.com)
[![License](https://img.shields.io/badge/License-MIT-yellow)](LICENSE)

---

## ✨ Features

| Module | Description |
|---|---|
| 🤖 **AI Chat Agent** | IBM Watsonx Granite-powered conversational agent with RAG context |
| 📅 **Appointment Management** | Book, view, cancel, and reschedule appointments |
| 👨‍⚕️ **Doctor Availability** | Real-time doctor schedules and specialty filtering |
| 📋 **Patient Records** | Secure medical history, medications, and allergy data |
| ⚖️ **BMI Calculator** | Interactive BMI tool with health advice |
| 👤 **Patient Profile** | Personalized health dashboard with full record view |
| 💡 **Health Tips** | Evidence-based daily wellness advice |
| ❓ **FAQs** | Searchable FAQ section with accordion UI |
| 🌙 **Dark Mode** | Full light/dark theme with persistent preference |
| 📱 **Mobile Responsive** | Fully responsive design with Bootstrap 5 |
| 🔒 **HIPAA-Aware** | Privacy-first design, no PII in logs, escalation triggers |

---

## 🗂️ Project Structure

```
HealthConnect-AI/
├── app.py                    # Flask backend + Watsonx integration
├── requirements.txt          # Python dependencies
├── .env                      # Secrets (NOT committed to git)
├── .env.example              # Template for .env
├── README.md                 # This file
├── templates/
│   └── index.html            # Single-page application HTML
└── static/
    ├── css/
    │   └── style.css         # Styles, dark mode, animations
    └── js/
        └── app.js            # Frontend logic, chat, dashboard
```

---

## 🚀 Quick Start

### 1. Prerequisites

- Python 3.10 or higher
- An [IBM Cloud account](https://cloud.ibm.com/registration)
- A [Watsonx.ai project](https://eu-de.dataplatform.cloud.ibm.com/) with Granite model access

### 2. Clone / Download

```bash
git clone https://github.com/your-org/healthconnect-ai.git
cd healthconnect-ai
```

### 3. Create a virtual environment

```bash
python -m venv venv

# Windows
venv\Scripts\activate

# macOS / Linux
source venv/bin/activate
```

### 4. Install dependencies

```bash
pip install -r requirements.txt
```

### 5. Configure environment variables

```bash
# Copy the template
cp .env.example .env
```

Open `.env` and fill in your values:

```ini
IBM_API_KEY=your_ibm_cloud_api_key_here
IBM_PROJECT_ID=your_watsonx_project_id_here
IBM_WATSONX_URL=https://us-south.ml.cloud.ibm.com
FLASK_SECRET_KEY=change_this_in_production
```

> **How to get IBM credentials:**
> 1. Log in at [cloud.ibm.com](https://cloud.ibm.com)
> 2. Go to **Manage → Access (IAM) → API keys** → Create
> 3. Open your Watsonx.ai project → **Manage → General** → copy **Project ID**
> 4. Choose the correct regional URL (us-south, eu-de, etc.)

### 6. Run the application

```bash
python app.py
```

Open your browser at **http://localhost:5000** 🎉

---

## ⚙️ AGENT_INSTRUCTIONS — Customise Agent Behaviour

In `app.py`, find the `AGENT_INSTRUCTIONS` block (clearly marked):

```python
# ============================================================
#  AGENT INSTRUCTIONS — Customize agent behavior here
# ============================================================
AGENT_INSTRUCTIONS = """
You are HealthConnect AI ...
"""
```

You can modify:
- **Tone** — formal, friendly, clinical
- **Roles** — add/remove patient/doctor/staff capabilities
- **Escalation triggers** — keywords that route to human staff
- **Output format** — add structured JSON, include specific fields
- **Compliance rules** — adjust HIPAA/GDPR wording
- **Language** — add multilingual instructions

---

## 🔌 API Reference

All endpoints return JSON.

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/` | Main application UI |
| `POST` | `/api/chat` | Send message to AI agent |
| `GET` | `/api/appointments` | List all appointments |
| `POST` | `/api/appointments` | Book a new appointment |
| `GET` | `/api/doctors` | List doctors and availability |
| `GET` | `/api/patients` | List patient records |
| `POST` | `/api/bmi` | Calculate BMI |
| `GET` | `/api/health-tips` | Get health tips |
| `GET` | `/api/faqs` | Get FAQs |
| `GET` | `/api/dashboard-stats` | Dashboard statistics |
| `POST` | `/api/clear-history` | Clear chat session history |
| `GET` | `/health` | Health check / status |

### Example: Chat API

```bash
curl -X POST http://localhost:5000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "Book an appointment with a cardiologist"}'
```

Response:
```json
{
  "response": "I'd be happy to help schedule an appointment! ...",
  "timestamp": "14:32",
  "model": "ibm/granite-3-3-8b-instruct"
}
```

---

## 🌐 Deployment

### Option A — Gunicorn (Production)

```bash
gunicorn -w 4 -b 0.0.0.0:5000 app:app
```

### Option B — Docker

```dockerfile
FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE 5000
CMD ["gunicorn", "-w", "4", "-b", "0.0.0.0:5000", "app:app"]
```

```bash
docker build -t healthconnect-ai .
docker run -p 5000:5000 --env-file .env healthconnect-ai
```

### Option C — IBM Code Engine

```bash
# Install IBM Cloud CLI + Code Engine plugin
ibmcloud login
ibmcloud ce project create --name healthconnect-ai
ibmcloud ce app create \
  --name healthconnect-ai \
  --image icr.io/your-namespace/healthconnect-ai \
  --port 5000 \
  --env-from-secret healthconnect-secrets
```

### Option D — Heroku / Railway / Render

1. Add a `Procfile`:
   ```
   web: gunicorn app:app
   ```
2. Set all `.env` variables as platform environment variables.
3. Deploy via Git push.

---

## 🔒 Security Checklist

- [ ] **Never commit `.env`** — it is in `.gitignore`
- [ ] Set a strong `FLASK_SECRET_KEY` in production
- [ ] Set `FLASK_DEBUG=False` in production
- [ ] Use HTTPS in production (TLS termination at proxy/load balancer)
- [ ] Rotate your IBM API key regularly
- [ ] Add authentication (e.g., Flask-Login) before real patient data

---

## 🧪 Demo Mode

If `IBM_API_KEY` is not set or is still `your_ibm_cloud_api_key_here`, the app
automatically runs in **Demo Mode** — all AI responses are generated by the built-in
rule-based fallback engine. Full UI, appointments, BMI, and all other features work
without any IBM credentials.

Check mode at: `GET /health` → field `"watsonx": "demo_mode"` or `"configured"`.

---

## 📋 Requirements

```
flask==3.0.3
flask-cors==4.0.1
python-dotenv==1.0.1
ibm-watsonx-ai==1.1.2
requests==2.32.3
gunicorn==22.0.0
```

---

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

---

## ⚕️ Medical Disclaimer

> HealthConnect AI is a **demonstration application** designed to showcase IBM Watsonx
> AI capabilities in healthcare scheduling. It is **not** a licensed medical device,
> does **not** provide medical diagnoses, and is **not** a substitute for professional
> medical advice. Always consult a qualified healthcare professional for medical decisions.

---

## 📄 License

MIT License © 2024 HealthConnect AI Team

---

*Built with ❤️ using [IBM Watsonx](https://www.ibm.com/watsonx) · [Flask](https://flask.palletsprojects.com) · [Bootstrap 5](https://getbootstrap.com)*
