INSERT INTO nodes (node_id, node_name, position, status, last_seen)
VALUES
  (
    'NODE-01',
    'ชุดอุปกรณ์ที่ 1 - ชั้นบนด้านซ้าย',
    'ชั้นบนด้านซ้าย',
    'offline',
    NULL
  ),
  (
    'NODE-02',
    'ชุดอุปกรณ์ที่ 2 - ชั้นล่างด้านขวา',
    'ชั้นล่างด้านขวา',
    'offline',
    NULL
  )
ON DUPLICATE KEY UPDATE
  node_name = VALUES(node_name),
  position = VALUES(position),
  status = VALUES(status),
  last_seen = VALUES(last_seen);
