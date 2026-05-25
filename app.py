import os
# pyrefly: ignore [missing-import]
from flask import Flask, render_template, jsonify, request, send_from_directory
import requests

app = Flask(__name__, static_folder='static', template_folder='static')

# Firebase 專案指定的 Realtime Database 端點
FIREBASE_URL = "https://fire-app-abc3b-default-rtdb.firebaseio.com/expenses"

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/expenses', methods=['GET'])
def get_expenses():
    try:
        response = requests.get(f"{FIREBASE_URL}.json")
        if response.status_code == 200 and response.json():
            data = response.json()
            structured_list = []
            # 解析 Firebase 的隨機 Key 作為資料庫專屬唯一 ID
            for key, val in data.items():
                structured_list.append({
                    "id": key,
                    "date": val.get("date"),
                    "category": val.get("category"),
                    "detail": val.get("detail"),
                    "amount": val.get("amount")
                })
            return jsonify(structured_list), 200
        return jsonify([]), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/expenses', methods=['POST'])
def add_expense():
    try:
        data = request.json
        if not data:
            return jsonify({"error": "缺少必要資料"}), 400
        
        response = requests.post(f"{FIREBASE_URL}.json", json=data)
        if response.status_code == 200:
            return jsonify({"success": True, "firebase_key": response.json().get("name")}), 200
        return jsonify({"error": "同步至 Firebase 時失敗"}), 400
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/expenses/<expense_id>', methods=['DELETE'])
def delete_expense(expense_id):
    try:
        # 新增符合 Pro 計畫書規格的物理刪除 API 端點
        response = requests.delete(f"{FIREBASE_URL}/{expense_id}.json")
        if response.status_code == 200:
            return jsonify({"success": True}), 200
        return jsonify({"error": "從 Firebase 刪除資料時失敗"}), 400
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# 支援 PWA 機制所需之靜態路由
@app.route('/manifest.json')
def serve_manifest():
    return send_from_directory(app.static_folder, 'manifest.json')

@app.route('/sw.js')
def serve_sw():
    return send_from_directory(app.static_folder, 'sw.js', mimetype='application/javascript')

if __name__ == '__main__':
    # 支援透過 python 20260514_app/app.py 獨立啟動
    print("正在啟動 記帳 APP Pro (20260514_app) 核心伺服器...")
    app.run(debug=True, host='0.0.0.0', port=5000)