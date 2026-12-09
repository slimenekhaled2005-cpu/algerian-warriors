import {waitUntil} from './node_modules/@vercel/functions/wait-until.js';
import existing from '../internal/staging-handler.mjs';
import {stagingDatabase} from '../staging-database.mjs';
import {withMeta} from '../meta-tracking.mjs';
export default withMeta(existing,stagingDatabase,process.env,fetch,waitUntil);
