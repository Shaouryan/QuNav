# NavPod wire protocol v2

Frame: `4E 50 | version u8 | type u8 | flags u8 | sequence u8 | payloadLength u16 LE | payload | CRC16-CCITT u16 LE`. CRC covers version through payload. Unknown versions are rejected; v1 navigation decoding remains supported.

Navigation payload v2:

| Offset | Type | Meaning |
|---|---|---|
| 0 | u8 | ManeuverType enum |
| 1 | u32 LE | Distance to maneuver, metres |
| 5 | u16 LE | Heading, decidegrees |
| 7 | u16 LE | Speed, 0.1 km/h |
| 9 | u32 LE | Remaining route, metres |
| 13 | u8 | Arrival flag |
| 14 | u8 | Device battery % |
| 15 | u8 | Phone battery % |
| 16 | u8 | UTF-8 street byte length, max 31 |
| 17 | bytes | UTF-8 street |

Packet IDs: navigation 1, battery 2, status 3, heartbeat 4, acknowledgement 5, firmware chunk 6, sensor 7, configuration 8, ping 9, keepalive 10, phone battery 11, firmware version 12. ACK payload byte 1 means accepted. Sequence numbers wrap at 255. Navigation packets fit within negotiated MTU; future OTA chunks must use `mtu - 3` as their maximum write size.
