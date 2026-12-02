# granary-menu

카페 그래너리 메뉴 사진 페이지. 메뉴판에 인쇄된 QR이 이 주소를 가리킵니다.

- 주소: https://gipstudio.github.io/granary-menu/
- 모바일 전용: 휴대폰 한 화면(최대 430px) 기준으로 만듭니다. PC에서 열면 같은 휴대폰 화면이 가운데 보입니다.

## 바꾸면 안 되는 것 (인쇄된 QR이 죽습니다)

- 저장소 이름 `granary-menu`
- 저장소 공개 상태 (Public)
- Settings → Pages 설정 (main 브랜치, 루트 `/`)
- 첫 화면 파일 이름 `index.html` (루트에 그대로)

디자인·사진·문구는 마음대로 바꿔도 됩니다.

## 다른 PC에서 디자인하는 법

1. GitHub에 **gipstudio 계정**으로 로그인합니다. 다른 사람 계정이라면 그 계정을 이 저장소의 Collaborator로 먼저 초대받습니다.
2. 둘 중 하나로 고칩니다.
   - 설치 없이: 브라우저로 https://github.com/gipstudio/granary-menu 에 들어가 키보드 `.`을 누르면 웹 편집기가 열립니다. 고친 뒤 Commit합니다.
   - 내 PC에서: `git clone https://github.com/gipstudio/granary-menu.git` → 파일 수정 → `git add -A && git commit -m "..." && git push`
   - Claude Code·Codex를 쓰면 이 README를 먼저 읽히고 시작합니다.
3. main에 올리면 약 1분 뒤 같은 주소에 반영됩니다. 휴대폰으로 QR을 찍어 확인합니다.

## 사진 넣는 법

- `images/` 폴더에 넣고 `index.html`의 `<main id="menu">` 안에 `<img src="images/파일이름.jpg" alt="메뉴 이름">`으로 넣습니다.
- 사진은 가로 1080~1600px, 한 장 300KB 안팎의 JPG·WebP로 줄여 올립니다. 휴대폰 데이터로도 빨리 열리게 하기 위해서입니다.
- 손님 얼굴·직원 개인정보가 나온 사진은 올리지 않습니다. 이 저장소는 공개입니다.
