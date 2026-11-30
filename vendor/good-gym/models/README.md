# Pose models

ONNX weights are not stored in git. They total ~90MB (one file is 52MB, over GitHub's 50MB warning) and make `git clone` unreliable on slow links.

`rtmlib` downloads matching checkpoints on first run when local files are missing.

Optional prefetch after `pip install -r requirements.txt`:

```bash
python -c "from rtmlib import Wholebody; Wholebody(mode='balanced')"
```

Upstream copies: https://github.com/yo-WASSUP/Good-GYM/tree/main/models
