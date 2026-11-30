"""本机组局共享服务。不依赖 Node，接口与 backends/plaza/src/plaza.js 一致。"""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
import random
import time
from urllib.parse import unquote, urlparse

STATE_PATH = os.path.join(os.path.dirname(__file__), 'data', 'plaza-state.json')

activities = []
messages_by_room = {}
seeded = False
waiting_matches = []
match_results = {}


def read_json(handler):
    length = int(handler.headers.get('Content-Length') or 0)
    if length <= 0:
        return {}
    raw = handler.rfile.read(length)
    try:
        data = json.loads(raw.decode('utf-8') or '{}')
    except json.JSONDecodeError:
        return {}
    return data if isinstance(data, dict) else {}


def activity_healthy(item):
    return bool(
        isinstance(item, dict)
        and item.get('id')
        and item.get('title')
        and item.get('sport')
        and item.get('campus')
        and item.get('roomId')
        and isinstance(item.get('members'), list)
        and int(item.get('maxMembers') or 0) > 0
    )


def seed_activities(items):
    """合并种子：补缺失局、用完整记录替换残缺记录。"""
    global seeded
    if not isinstance(items, list):
        seeded = True
        save_state()
        return activities

    index_by_id = {}
    for index, item in enumerate(activities):
        if isinstance(item, dict) and item.get('id'):
            index_by_id[item['id']] = index

    for item in items:
        if not isinstance(item, dict) or not item.get('id'):
            continue
        activity_id = item['id']
        if activity_id in index_by_id:
            current = activities[index_by_id[activity_id]]
            if activity_healthy(item) and not activity_healthy(current):
                activities[index_by_id[activity_id]] = item
            continue
        activities.append(item)
        index_by_id[activity_id] = len(activities) - 1

    # 丢掉无法在广场展示的残缺记录，避免污染客户端
    activities[:] = [item for item in activities if activity_healthy(item)]
    seeded = True
    save_state()
    return activities


def save_activity(activity):
    global seeded
    if not isinstance(activity, dict) or not activity.get('id'):
        return None
    for index, item in enumerate(activities):
        if item.get('id') == activity.get('id'):
            activities[index] = activity
            seeded = True
            save_state()
            return activity
    activities.insert(0, activity)
    seeded = True
    save_state()
    return activity


def list_messages(room_id):
    return list(messages_by_room.get(room_id, []))


def add_message(room_id, message):
    if not room_id or not isinstance(message, dict):
        return []
    bucket = messages_by_room.setdefault(room_id, [])
    exists = any(
        item.get('id') == message.get('id') and item.get('content') == message.get('content')
        for item in bucket
    )
    if not exists:
        bucket.append(message)
    save_state()
    return list(bucket)


def user_card(ticket):
    goal = ticket.get('goal') or ''
    return {
        'id': ticket.get('userId'),
        'nickname': ticket.get('nickname') or '同学',
        'avatarText': ticket.get('avatarText') or '同',
        'tags': [goal] if goal else ['现在有空'],
    }


def matched_payload(me, other, room_id):
    return {
        'status': 'matched',
        'matchId': me['matchId'],
        'roomId': room_id,
        'targetUser': user_card(other),
        'goal': me.get('goal') or '',
        'campus': me.get('campus') or '',
    }


def join_match(body):
    user_id = str((body or {}).get('userId') or '')
    if not user_id:
        return None
    waiting_matches[:] = [item for item in waiting_matches if item.get('userId') != user_id]
    me = {
        'matchId': f'srv_{int(time.time() * 1000)}_{random.randint(100, 999)}',
        'userId': user_id,
        'nickname': (body or {}).get('nickname') or '同学',
        'avatarText': (body or {}).get('avatarText') or '同',
        'campus': (body or {}).get('campus') or '',
        'goal': (body or {}).get('goal') or '',
    }
    for other in list(waiting_matches):
        if me['campus'] and other.get('campus') and me['campus'] != other.get('campus'):
            continue
        waiting_matches.remove(other)
        room_id = f"room_{me['matchId']}"
        match_results[me['matchId']] = matched_payload(me, other, room_id)
        match_results[other['matchId']] = matched_payload(other, me, room_id)
        save_state()
        return match_results[me['matchId']]
    waiting_matches.append(me)
    match_results[me['matchId']] = {'status': 'matching', 'matchId': me['matchId']}
    save_state()
    return match_results[me['matchId']]


def match_status(match_id):
    return match_results.get(match_id) or {'status': 'cancelled', 'matchId': match_id}


def cancel_match(match_id):
    waiting_matches[:] = [item for item in waiting_matches if item.get('matchId') != match_id]
    current = match_results.get(match_id)
    if current and current.get('status') == 'matching':
        match_results[match_id] = {'status': 'cancelled', 'matchId': match_id}
    save_state()
    return match_results.get(match_id) or {'status': 'cancelled', 'matchId': match_id}


def save_state():
    folder = os.path.dirname(STATE_PATH)
    os.makedirs(folder, exist_ok=True)
    payload = {
        'activities': activities,
        'messages': messages_by_room,
        'seeded': seeded,
        'waiting': waiting_matches,
        'matches': match_results,
    }
    temp_path = STATE_PATH + '.tmp'
    with open(temp_path, 'w', encoding='utf-8') as handle:
        json.dump(payload, handle, ensure_ascii=False)
    os.replace(temp_path, STATE_PATH)


def load_state():
    global seeded
    if not os.path.exists(STATE_PATH):
        return
    try:
        with open(STATE_PATH, 'r', encoding='utf-8') as handle:
            data = json.load(handle)
    except (OSError, json.JSONDecodeError):
        return
    activities[:] = data.get('activities') or []
    messages_by_room.clear()
    messages_by_room.update(data.get('messages') or {})
    waiting_matches[:] = data.get('waiting') or []
    match_results.clear()
    match_results.update(data.get('matches') or {})
    seeded = bool(data.get('seeded') or activities)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        print('[plaza]', self.address_string(), fmt % args)

    def _cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
        self.send_header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')

    def _json(self, code, payload):
        body = json.dumps(payload, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self._cors()
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        path = unquote(urlparse(self.path).path)
        if path == '/health':
            self._json(200, {'ok': True, 'service': 'ai-sports-plaza', 'plaza': True})
            return
        if path == '/api/activities':
            self._json(200, {'activities': activities})
            return
        if path.startswith('/api/match/') and path.count('/') == 3:
            match_id = path.split('/')[-1]
            self._json(200, match_status(match_id))
            return
        prefix = '/api/rooms/'
        suffix = '/messages'
        if path.startswith(prefix) and path.endswith(suffix):
            room_id = path[len(prefix):-len(suffix)]
            self._json(200, {'messages': list_messages(room_id)})
            return
        self._json(404, {'message': 'not found'})

    def do_POST(self):
        path = unquote(urlparse(self.path).path)
        body = read_json(self)
        if path == '/api/activities/seed':
            self._json(200, {'activities': seed_activities(body.get('activities'))})
            return
        if path == '/api/activities':
            activity = body.get('activity') if isinstance(body.get('activity'), dict) else body
            saved = save_activity(activity)
            if not saved:
                self._json(400, {'message': '缺少组局数据'})
                return
            self._json(200, {'activity': saved})
            return
        if path == '/api/match/join':
            result = join_match(body)
            if not result:
                self._json(400, {'message': '缺少用户'})
                return
            self._json(200, result)
            return
        if path == '/api/match/cancel':
            self._json(200, cancel_match(str(body.get('matchId') or '')))
            return
        prefix = '/api/rooms/'
        suffix = '/messages'
        if path.startswith(prefix) and path.endswith(suffix):
            room_id = path[len(prefix):-len(suffix)]
            message = body.get('message') if isinstance(body.get('message'), dict) else body
            if not message or not message.get('content'):
                self._json(400, {'message': '缺少消息内容'})
                return
            self._json(200, {'messages': add_message(room_id, message)})
            return
        self._json(404, {'message': 'not found'})


if __name__ == '__main__':
    load_state()
    server = ThreadingHTTPServer(('127.0.0.1', 8787), Handler)
    print('[plaza] listening on http://127.0.0.1:8787')
    server.serve_forever()
