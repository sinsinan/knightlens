# Contributing to KnightLens

Thank you for helping improve KnightLens!

## Feature Requests & Bug Reports

Not writing code yet? Opening well-scoped feedback helps just as much:

- [Request a Feature](https://github.com/sinsinan/knightlens/issues/new?template=feature_request.yml)
- [Report a Bug](https://github.com/sinsinan/knightlens/issues/new?template=bug_report.yml)

## Guidelines

1. **License Compatibility:** This project is licensed under **GPL-3.0-only**. Any new dependencies or assets must be GPL-3.0 compatible (MIT, BSD, ISC, Apache-2.0, GPL-2.0+, CC BY-SA 3.0/4.0).
2. **Respect Third-Party Trademarks & Privacy:**
   - Do not commit personal game archives (`data/`), API keys, or real player handles into source files or test fixtures.
   - Keep UI branding original — do not copy proprietary icons, mascots, or visual trade dress from commercial chess sites.
3. **Public API Etiquette:** Any Chess.com or Lichess integration must use official public APIs with respectful rate-limiting (`Retry-After`) and an identifying `User-Agent`.

## Development Checks

Before opening a pull request, run:

```bash
npm test
npm run build
```
