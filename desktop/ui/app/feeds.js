// SPDX-License-Identifier: GPL-3.0-or-later
// Online calendars through the app instead of the page, which may only read
// servers that allow web pages. Loaded before every page that reads events.

import {setFeedReader} from './sources.js';
import {call} from './shell.js';

setFeedReader(url => call('read_feed', {url}).catch(e => {
    throw new Error(String(e));
}));
