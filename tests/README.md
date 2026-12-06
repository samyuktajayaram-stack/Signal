# Tests

`run.py` loads the extension in Chromium (Playwright), serves X- and Instagram-shaped pages with fictional posts (`fixtures/`: the "Riverton" posts written for the study, with abstract placeholder pictures), and walks through the logo, the sentence, the questions, a cue card, Spread, the popup and the Atlas. Screenshots go to `tests/shots/`.

```
pip install playwright && playwright install chromium
SIGNAL_TEST_IMAGES=http://127.0.0.1:8799/ npm start      # the helper fetches fixture pictures from a local folder:
(cd tests/fixtures/media && python3 -m http.server 8799)  # in a third terminal
python3 tests/run.py                                      # or xvfb-run -a python3 tests/run.py on Linux
```
