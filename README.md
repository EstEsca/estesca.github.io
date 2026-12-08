# estesca.github.io

블로그 배포용 저장소. 글의 원본은 비공개 저장소 `ue-tech-notes` 에 있고, 여기에는 공개한 글의 사본만 들어옴.

- 글 넣기: `ue-tech-notes` 에서 `python tools/publish.py --site <이 저장소 경로>` → 여기서 commit · push
- 배포: `main` 에 push 하면 Actions(`deploy.yml`)가 Hugo 로 빌드해 Pages 에 올림
- 테마: PaperMod(빌드 때 받음, 커밋 안 함)
- `content/posts/` 를 손으로 고치지 않음 — 원본을 고치고 다시 내보냄
