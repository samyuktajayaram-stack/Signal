# Privacy

**What stays on your computer**
- The posts you scroll past on X and Instagram. Signal's helper (`npm start`) reads them, runs its models and keeps the results in memory. They're gone when the helper stops.
- Whatever listening hears. Chrome turns speech into text, and Signal compares the last 30 seconds on your computer, then drops it. Nothing said is written to disk or logged.
- Signal keeps no log of what you browse or click.

**What leaves your computer, and only when you choose it**
- **Claude checks.** When you ask Signal to check a post, or choose to check every post with a cue, the post's text, up to two of its pictures, its date and its account name are sent to Anthropic's API with your key, which searches the web. The result is saved in `helper/data/live/claude/` so the post isn't checked twice. Delete that folder to clear them.
- **Speech to text.** While listening is on, Chrome's speech recognition sends audio to Google to be turned into text. That is how Chrome's Web Speech API works.
- **Pictures.** The helper downloads a post's picture from X's or Instagram's own servers to run the image model on it.

**What Signal reads on X.** A small script (`extension/page/x-bridge.js`) reads the data X's own page has already loaded, such as when an account joined. It makes no requests of its own.

**Who can talk to the helper.** It listens only on this computer (127.0.0.1), and its extension endpoints answer only requests that carry Signal's own header, which a web page can't send to another site.
