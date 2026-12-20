<<<<<<< HEAD
# Smart Attendance System using Face Recognition

Next.js + PostgreSQL dashboard that enrolls your own student-face dataset, recognises
faces from the **laptop camera** (ESP32-CAM ready), and records attendance as
**Student Name · Date · Time · Status (Present / Absent)**.

---

## Run it on your computer (Windows / macOS / Linux)

### 1. Install PostgreSQL and create the database (one time)

```bash
psql -U postgres -c "CREATE DATABASE app_db;"
```

On Windows make sure the **postgresql-x64** service is running
(`Win + R` → `services.msc`).

### 2. Create a `.env` file in the project root

```env
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@127.0.0.1:5432/app_db
```

> `.env` is **not** copied when you move/zip the project — this missing file is the
> usual cause of the error
> `Failed to execute 'json' on 'Response': Unexpected token '<', "<!DOCTYPE "...`.
> The app now falls back to the default local URL and shows a clear on-screen message
> instead of crashing, but you should still create `.env`.

### 3. Install and start

```bash
npm install
npm run dev
```

Open http://localhost:3000 — the tables (`students`, `face_samples`, `attendance`,
`recognition_logs`) are **created automatically** on the first request.

Check the sidebar: a green dot means "Database connected".

---

## How to use

1. **📁 Upload Dataset** – drag your dataset folder, pick a folder, select images, or
   upload a ZIP. Best structure:

   ```
   dataset/
     Ravi Kumar/    img1.jpg img2.jpg ...
     Anita Sharma/  img1.jpg ...
   ```

   Names/roll numbers are auto-filled and editable. Click **Train & Enroll Dataset** —
   each photo is converted into a 128-D face encoding in your browser.

2. **🎥 Live Recognition** – click **Start Camera**. Faces are detected, matched
   against the dataset, and matches are auto-marked **PRESENT** with a timestamp.
   Unknown faces are flagged and never marked present.

3. **Close session & mark absentees** – every student who was not recognised is
   recorded as **ABSENT** for the day.

4. **📊 Dashboard / 🗂️ Reports** – view and filter the register, override any record
   manually, and export CSV.

---

## Camera requirements

Browsers only allow camera access on `http://localhost` or HTTPS. Running on
`localhost` is fine. Allow the camera permission prompt.

## Switching to ESP32-CAM later

The board (or a small Python bridge) just posts to the same API:

```http
POST /api/attendance
Content-Type: application/json

{ "studentId": 3, "confidence": 0.82, "method": "esp32-cam" }
```

Records appear in the dashboard with `esp32-cam` in the Device column.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| "Unexpected token '<'" / "server returned an error page" | PostgreSQL not running or wrong `DATABASE_URL`. Fix `.env`, restart `npm run dev`. |
| Sidebar dot is red | Click it to retry; check the terminal for the exact database error. |
| "database app_db does not exist" | `psql -U postgres -c "CREATE DATABASE app_db;"` |
| No faces detected in dataset photos | Use clear, front-facing photos; very small/blurry faces are skipped (reported per student). |
| Camera won't start | Allow camera permission, close other apps using the webcam, use `localhost`. |
=======
# SMART-ATTENDANCE-SYSTEM-USING-FACE-RECOGNITION
>>>>>>> origin/main


