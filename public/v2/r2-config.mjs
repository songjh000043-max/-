// 사진 저장소(cloudflare/media-worker) 주소: 비밀이 아니며, 로그인 확인은 Worker가 한다.
// 빈 문자열('')이면 새 사진을 기존 Firestore 경로(m_/p_)로 저장한다. 이미 R2에 있는 사진이 생긴 뒤에는 비우지 말 것(그 사진을 읽지 못함).
export const R2_URL = 'https://flash-media-worker.flash-media-worker-deploy.workers.dev';
