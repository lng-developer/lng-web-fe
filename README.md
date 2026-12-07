# LNG Web FE

React 19, TypeScript, Vite, Ant Design 6, SCSS Modules, TanStack Query và Zustand.

Quy chuẩn cấu trúc thư mục, naming convention, và pattern cho từng phần (styling, state,
data fetching, form, i18n...) được mô tả chi tiết trong **[CONVENTIONS.md](./CONVENTIONS.md)**.
Tham khảo **[DESIGN.md](./DESIGN.md)** trước khi thay đổi giao diện.

## Yêu cầu

- Node.js 24 theo `.nvmrc`.

## Bắt đầu

```bash
npm ci
cp .env.example .env   # PowerShell: Copy-Item .env.example .env
npm run dev
```

Frontend chạy tại `http://localhost:5173`.

## Scripts

| Script             | Mô tả                                     |
| ------------------ | ----------------------------------------- |
| `npm run dev`      | Chạy dev server (Vite)                    |
| `npm run build`    | Build production vào `dist/`              |
| `npm run preview`  | Preview bản build                         |
| `npm run lint`     | Kiểm tra ESLint                           |
| `npm run lint:fix` | Tự sửa lỗi ESLint (bao gồm thứ tự import) |
| `npm run format`   | Format code với Prettier                  |

## Kiểm tra trước khi mở PR

Chạy `npm run typecheck`, `npm run lint`, `npm run build` và test của module thay đổi.
Chạy `npm run performance:bundle` để xem kích thước build sau gzip.
