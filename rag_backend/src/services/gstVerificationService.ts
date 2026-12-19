// src/services/gstVerificationService.ts
import axios, { AxiosInstance } from 'axios';
import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';
import * as random from 'crypto';

import * as https from 'https';

interface GSTSession {
  sessionId: string;
  cookies: string;
  createdAt: Date;
}

interface GSTVerificationResult {
  success: boolean;
  data?: any;
  error?: string;
  errorCode?: string;
}

// In-memory store for session management (use Redis for production)
const SESSIONS: Map<string, GSTSession> = new Map();
const SESSION_TIMEOUT = 15 * 60 * 1000; // 15 minutes

// Path for storing captcha images
const CAPTCHA_DIR = path.join(__dirname, '../../static/captchas');

// Ensure captcha directory exists
if (!fs.existsSync(CAPTCHA_DIR)) {
  fs.mkdirSync(CAPTCHA_DIR, { recursive: true });
}

const GST_HEADERS = {
  'Referer': 'https://services.gst.gov.in/services/searchtp',
  'Content-Type': 'application/json',
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
};

const httpsAgent = new https.Agent({
  rejectUnauthorized: false,
  keepAlive: true,
});

const withRetry = async <T>(fn: () => Promise<T>, retries = 3): Promise<T> => {
  for (let i = 0; i < retries; i++) {
    try {
      return await fn();
    } catch (err: any) {
      if (i === retries - 1) throw err;
      await new Promise(r => setTimeout(r, 1000));
    }
  }
  throw new Error("Max retries reached");
};

/**
 * Create a new GST verification session with fresh captcha
 */
export async function initializeGSTSession(): Promise<{
  sessionId: string;
  captchaB64: string;
  captchaUrl: string;
}> {
  const sessionId = uuidv4();
  
  // Create axios instance with session cookies
  const axiosInstance = axios.create({
    withCredentials: true,
    validateStatus: () => true, // Don't throw on any status
    httpsAgent,
    timeout: 15000, // 15 seconds timeout
  });

  try {
    let currentCookies = '';
    const extractCookies = (headers: any) => {
      const setCookies = headers['set-cookie'];
      if (setCookies) {
        const newCookies = setCookies.map((c: string) => c.split(';')[0]).join('; ');
        currentCookies = currentCookies ? `${currentCookies}; ${newCookies}` : newCookies;
      }
    };

    // Open GST page first to get cookies
    const resp1 = await withRetry(() => axiosInstance.get('https://services.gst.gov.in/services/searchtp', {
      headers: GST_HEADERS,
    }));
    extractCookies(resp1.headers);

    // Fetch captcha
    const randomVal = Math.random().toString();
    const captchaResp = await withRetry(() => axiosInstance.get(
      `https://services.gst.gov.in/services/captcha?rnd=${randomVal}`,
      { headers: { ...GST_HEADERS, Cookie: currentCookies }, responseType: 'arraybuffer' }
    ));
    extractCookies(captchaResp.headers);

    if (captchaResp.status !== 200) {
      throw new Error(`Failed to fetch captcha: ${captchaResp.status}`);
    }

    const captchaBuffer = captchaResp.data;
    const captchaB64 = Buffer.from(captchaBuffer).toString('base64');

    // Save captcha image to disk
    const captchaPath = path.join(CAPTCHA_DIR, `${sessionId}.png`);
    fs.writeFileSync(captchaPath, captchaBuffer);

    // Store session
    const session: GSTSession = {
      sessionId,
      cookies: currentCookies,
      createdAt: new Date(),
    };
    SESSIONS.set(sessionId, session);

    // Auto-cleanup after timeout
    setTimeout(() => {
      SESSIONS.delete(sessionId);
      try {
        fs.unlinkSync(captchaPath);
      } catch (e) {
        // File might already be deleted
      }
    }, SESSION_TIMEOUT);

    return {
      sessionId,
      captchaB64,
      captchaUrl: `/static/captchas/${sessionId}.png`,
    };
  } catch (error: any) {
    console.error('Error initializing GST session:', error.message);
    throw new Error(`Failed to initialize GST verification: ${error.message}`);
  }
}

/**
 * Verify captcha and fetch GST details
 */
export async function verifyCaptchaAndFetchDetails(
  sessionId: string,
  gstin: string,
  captcha: string
): Promise<GSTVerificationResult> {
  const session = SESSIONS.get(sessionId);
  if (!session) {
    return {
      success: false,
      error: 'Session not found or ended',
      errorCode: 'SESSION_EXPIRED',
    };
  }

  try {
    const axiosInstance = axios.create({
      withCredentials: true,
      validateStatus: () => true,
      httpsAgent,
      timeout: 15000,
    });

    let currentCookies = session.cookies;
    const extractCookies = (headers: any) => {
      const setCookies = headers['set-cookie'];
      if (setCookies) {
        const newCookies = setCookies.map((c: string) => c.split(';')[0]).join('; ');
        currentCookies = currentCookies ? `${currentCookies}; ${newCookies}` : newCookies;
      }
    };

    const payload = { gstin, captcha };
    const response = await withRetry(() => axiosInstance.post(
      'https://services.gst.gov.in/services/api/search/taxpayerDetails',
      payload,
      { headers: { ...GST_HEADERS, Cookie: currentCookies } }
    ));
    extractCookies(response.headers);

    const details = response.data;

    // Invalid captcha - fetch new one
    if (details.errorCode === 'SWEB_9000') {
      try {
        const randomVal = Math.random().toString();
        const captchaResp = await withRetry(() => axiosInstance.get(
          `https://services.gst.gov.in/services/captcha?rnd=${randomVal}`,
          { headers: { ...GST_HEADERS, Cookie: currentCookies }, responseType: 'arraybuffer' }
        ));
        extractCookies(captchaResp.headers);

        if (captchaResp.status === 200) {
          const newCaptchaBuffer = captchaResp.data;
          const newCaptchaB64 = Buffer.from(newCaptchaBuffer).toString('base64');

          // Save new captcha
          const captchaPath = path.join(CAPTCHA_DIR, `${sessionId}.png`);
          fs.writeFileSync(captchaPath, newCaptchaBuffer);
          
          session.cookies = currentCookies;
          SESSIONS.set(sessionId, session);

          return {
            success: false,
            error: "That captcha didn't match. Please try again.",
            errorCode: 'INVALID_CAPTCHA',
            data: {
              captchaB64: newCaptchaB64,
              captchaUrl: `/static/captchas/${sessionId}.png`,
            },
          };
        }
      } catch (e) {
        console.error('Error fetching new captcha:', e);
      }

      return {
        success: false,
        error: "That captcha didn't match. Please try again.",
        errorCode: 'INVALID_CAPTCHA',
      };
    }

    // Success - fetch additional details
    const profileData = await fetchProfileDetails(axiosInstance, gstin, currentCookies);
    const goodsData = await fetchGoodsDetails(axiosInstance, gstin, currentCookies);

    // Cleanup session
    SESSIONS.delete(sessionId);
    const captchaPath = path.join(CAPTCHA_DIR, `${sessionId}.png`);
    try {
      fs.unlinkSync(captchaPath);
    } catch (e) {
      // File might already be deleted
    }

    return {
      success: true,
      data: {
        details: details,
        filing_frequency: profileData,
        goods_services: goodsData,
      },
    };
  } catch (error: any) {
    console.error('Error verifying captcha:', error.message);
    return {
      success: false,
      error: error.message || 'Failed to verify captcha',
    };
  }
}

/**
 * Fetch taxpayer profile details
 */
async function fetchProfileDetails(axiosInstance: AxiosInstance, gstin: string, cookies: string): Promise<any> {
  try {
    const response = await withRetry(() => axiosInstance.get(
      `https://services.gst.gov.in/services/api/search/taxpayerProfileDetails?fy=2026&gstin=${gstin}`,
      { headers: { ...GST_HEADERS, Cookie: cookies } }
    ));
    
    const profileJson = response.data || {};
    const quarterMap: Record<string, string> = { "Q1": "Apr-Jun", "Q2": "Jul-Sep", "Q3": "Oct-Dec", "Q4": "Jan-Mar" };
    const frequencyMap: Record<string, string> = { "M": "Monthly", "Q": "Quarterly" };
    
    const filingData: any[] = [];
    const responseArray = profileJson?.data?.response || [];
    
    for (const row of responseArray) {
      const quarter = quarterMap[row.quarter] || row.quarter;
      const frequency = frequencyMap[row.preference] || row.preference;
      filingData.push({ quarter, frequency });
    }
    
    return filingData;
  } catch (error: any) {
    console.error('Error fetching profile details:', error.message);
    return { error: 'We couldn\'t load profile details just now. Please try again in a moment.' };
  }
}

/**
 * Fetch goods/services details
 */
async function fetchGoodsDetails(axiosInstance: AxiosInstance, gstin: string, cookies: string): Promise<any> {
  try {
    const response = await withRetry(() => axiosInstance.get(
      `https://services.gst.gov.in/services/api/search/goodservice?gstin=${gstin}`,
      { headers: { ...GST_HEADERS, Cookie: cookies } }
    ));
    return response.data || {};
  } catch (error: any) {
    console.error('Error fetching goods details:', error.message);
    return { error: 'We couldn\'t load goods details just now. Please try again in a moment.' };
  }
}

/**
 * Cleanup expired sessions
 */
export function cleanupExpiredSessions(): void {
  const now = new Date();
  for (const [sessionId, session] of SESSIONS.entries()) {
    const age = now.getTime() - session.createdAt.getTime();
    if (age > SESSION_TIMEOUT) {
      SESSIONS.delete(sessionId);
      const captchaPath = path.join(CAPTCHA_DIR, `${sessionId}.png`);
      try {
        fs.unlinkSync(captchaPath);
      } catch (e) {
        // File might already be deleted
      }
    }
  }
}

// Cleanup expired sessions every 5 minutes
setInterval(cleanupExpiredSessions, 5 * 60 * 1000);
