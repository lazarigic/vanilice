import {chromium} from 'playwright';
import {markupSuite} from './markup-suite.js';

markupSuite(chromium);
