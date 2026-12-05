---
name: thermal-qr-scanner
description: Implement 203-DPI Direct Thermal sticker printing (40x30mm & 50x30mm), uppercase QR payloads, HID barcode guns, camera scanning, and Staged Scan Queues.
---

# Thermal Sticker & Industrial QR Scanner Skill

Activate this skill when touching `ThermalLabelModal.tsx`, `ScannerModal.tsx`, `useHidScanner.ts`, or warehouse scan workflows.

## 1. 203-DPI Direct Thermal Sticker Rules
- Hardware target: **Direct Thermal Self-Adhesive Top-Coated Labels** (`40x30mm` or `50x30mm`, 2mm gap, 1-across).
- CSS `@page` rule: `@page { size: 40mm 30mm; margin: 0mm; }` (or `50mm 30mm`), each label container strictly sized with `break-after: page` and `overflow: hidden`.
- Monochrome crispness: Use `<AloraLogo variant="monochrome" />` (`#000000` on `#FFFFFF`, zero grayscale halftones, zero checkerboard).
- QR Code density: `QRCodeSVG` with `level="Q"` (25% scratch recovery) and **100% UPPERCASE alphanumeric codes `<= 18` characters** (`ALR-R-000101`, `ALR-B-00042`, `ALR-U-009104`).
- **Steam Heat Rule**: Finished Goods stickers MUST display a crisp reminder (`TEMPEL SETELAH UAP DINGIN`) because direct thermal coating blackens above `70°C`.

## 2. Dual-Path Scanner & Staged Queue UX
- **HID Wedge (`useHidScanner`)**: Support dedicated scan input (`Enter`/`Tab` terminator for 50-80ms Bluetooth guns) plus rapid keystroke capture (`< 50ms` inter-key) when `document.body` is active so normal form typing is never hijacked.
- **Audio Feedback**: Web Audio API `880Hz` sine crisp beep (`90ms`) on valid staged scan; `220Hz` sawtooth double buzz (`180ms`) on duplicate/invalid QR.
- **Staged Scan Queue**: Multi-roll or multi-polybag scans append immediately into a visible Staged Queue without blocking modals per item; committing the batch triggers a single confirmation action.
