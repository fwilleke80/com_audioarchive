"""@brief Check rating dispatch failures and both production SQL sorting modes."""
import json
import os
from pathlib import Path
import re
import sqlite3
import subprocess

root = Path(__file__).resolve().parents[3]
php = os.environ.get('PHP_BIN', 'php')
for scenario in ['like', 'dislike', 'remove-like', 'remove-dislike', 'listener-failure', 'failed', 'inaccessible', 'csrf', 'get', 'sync']:
    output = subprocess.check_output([php, '-n', str(Path(__file__).with_suffix('.php')), scenario], text=True)
    response, trace = [json.loads(line) for line in output.strip().splitlines()]
    if scenario in ['failed', 'inaccessible', 'csrf', 'get', 'sync']:
        assert not trace['events'], (scenario, trace)
        assert response['success'] == (scenario == 'sync'), (scenario, response)
    else:
        assert response['success'] and trace['status'] == 200, (scenario, response)
        assert len(trace['events']) == 1, trace
        event = trace['events'][0]
        assert event['name'] == 'onPungaAnalyticsRecord', event
        assert event['payload'] == {
            'event_type': 'audio.dislike' if 'dislike' in scenario else 'audio.like',
            'component': 'com_audioarchive', 'view_name': 'clip',
            'item_type': 'audioarchive.clip', 'item_id': '12', 'item_title': 'Test clip'
        }, event

source = (root / 'pkg_audioarchive/com_audioarchive/site/src/Model/ArchiveModel.php').read_text()
start = source.index("'rating' =>")
expression = source[start:source.index('\n\t\t];', start)]
connection = sqlite3.connect(':memory:')
connection.executescript('CREATE TABLE clips(id INTEGER); CREATE TABLE test_audioarchive_ratings(clip_id INTEGER, vote INTEGER);')
for clip_id, votes in enumerate([[1]*3, [1]*5+[-1]*4, [], [1,-1], [-1], [-1]*3], 1):
    connection.execute('INSERT INTO clips VALUES (?)', (clip_id,))
    connection.executemany('INSERT INTO test_audioarchive_ratings VALUES (?,?)', [(clip_id, vote) for vote in votes])
for include_dislikes in [True, False]:
    sql_expression = expression.replace("($includeDislikes ? '' : ' AND ' . $db->quoteName('rs.vote') . ' = 1')", "''" if include_dislikes else "' AND ' . $db->quoteName('rs.vote') . ' = 1'")
    sql_expression = re.sub(r"\$db->quoteName\('([^']+)'(?:, '([^']+)')?\)", lambda match: repr(match[1]+(' '+match[2] if match[2] else '')), sql_expression)
    sql = ''.join(re.findall(r"'([^']*)'", sql_expression)[1:]).replace('#__', 'test_')
    expected = [(1,3),(2,1),(4,0),(3,0),(5,-1),(6,-3)] if include_dislikes else [(2,5),(1,3),(4,1),(6,0),(5,0),(3,0)]
    actual = connection.execute('SELECT a.id, '+sql+' AS score FROM clips a ORDER BY score DESC, a.id DESC').fetchall()
    assert actual == expected, actual
    actual = connection.execute('SELECT a.id, '+sql+' AS score FROM clips a ORDER BY score ASC, a.id ASC').fetchall()
    assert actual == list(reversed(expected)), actual
print('Rating endpoint: 10 scenarios passed; both sorting modes passed in both directions.')
