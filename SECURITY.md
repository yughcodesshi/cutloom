# Security Policy

## Local-first privacy model

Cutloom executes entirely inside your browser. Imported videos, images, audio files, and subtitle tracks are never uploaded to any server. Project timelines are persisted locally in `localStorage` and exported as `.cutloom.json` files on your device.

## Reporting a vulnerability

If you discover a security issue (for example, XSS via imported `.srt`/`.vtt` or `.cutloom.json` files, or a dependency vulnerability), please **do not** open a public issue with exploit details.

Instead, report it privately through GitHub's **Security Advisories** tab once the repository is published on GitHub, or contact the maintainer directly. Please include:

- A brief description of the issue and potential impact
- Steps or a minimal sample file to reproduce
- Browser version and OS

Maintainers aim to acknowledge reports within 72 hours and coordinate a fix before public disclosure.
