/// <reference types="vite/client" />

interface ImportMetaEnv {
  // 개발 서버에서 백엔드 대신 고정 응답 상태(src/fixtures/index.ts)를 쓴다. npm run dev:fixture가 normal로 켜고, 주소의 ?fixture=<상태>가 덮는다
  readonly VITE_FIXTURE?: string
}
