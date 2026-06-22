// src/services/gstVerificationService.ts
import axios, { AxiosInstance } from 'axios';
import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';
import * as random from 'crypto';

interface GSTSession {
  sessionId: string;
  axiosInstance: AxiosInstance;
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
  });

  try {
    // Open GST page first to get cookies
    await axiosInstance.get('https://services.gst.gov.in/services/searchtp', {
      headers: GST_HEADERS,
    });

    // Fetch captcha
    const randomVal = Math.random().toString();
    const captchaResp = await axiosInstance.get(
      `https://services.gst.gov.in/services/captcha?rnd=${randomVal}`,
      { headers: GST_HEADERS, responseType: 'arraybuffer' }
    );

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
      axiosInstance,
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
      error: 'Session not found or expired',
      errorCode: 'SESSION_EXPIRED',
    };
  }

  try {
    const payload = { gstin, captcha };
    const response = await session.axiosInstance.post(
      'https://services.gst.gov.in/services/api/search/taxpayerDetails',
      payload,
      { headers: GST_HEADERS }
    );

    const details = response.data;

    // Invalid captcha - fetch new one
    if (details.errorCode === 'SWEB_9000') {
      try {
        const randomVal = Math.random().toString();
        const captchaResp = await session.axiosInstance.get(
          `https://services.gst.gov.in/services/captcha?rnd=${randomVal}`,
          { headers: GST_HEADERS, responseType: 'arraybuffer' }
        );

        if (captchaResp.status === 200) {
          const newCaptchaBuffer = captchaResp.data;
          const newCaptchaB64 = Buffer.from(newCaptchaBuffer).toString('base64');

          // Save new captcha
          const captchaPath = path.join(CAPTCHA_DIR, `${sessionId}.png`);
          fs.writeFileSync(captchaPath, newCaptchaBuffer);

          return {
            success: false,
            error: 'Invalid captcha',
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
        error: 'Invalid captcha',
        errorCode: 'INVALID_CAPTCHA',
      };
    }

    // Success - fetch additional details
    const profileData = await fetchProfileDetails(session.axiosInstance, gstin);
    const goodsData = await fetchGoodsDetails(session.axiosInstance, gstin);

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
        taxpayerDetails: details,
        profile: profileData,
        goods: goodsData,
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
async function fetchProfileDetails(axiosInstance: AxiosInstance, gstin: string): Promise<any> {
  try {
    const response = await axiosInstance.get(
      `https://services.gst.gov.in/services/api/search/taxpayerProfileDetails?fy=2026&gstin=${gstin}`,
      { headers: GST_HEADERS }
    );
    return response.data || {};
  } catch (error: any) {
    console.error('Error fetching profile details:', error.message);
    return { error: 'Failed to fetch profile details' };
  }
}

/**
 * Fetch goods/services details
 */
async function fetchGoodsDetails(axiosInstance: AxiosInstance, gstin: string): Promise<any> {
  try {
    const response = await axiosInstance.get(
      `https://services.gst.gov.in/services/api/search/goodservice?gstin=${gstin}`,
      { headers: GST_HEADERS }
    );
    return response.data || {};
  } catch (error: any) {
    console.error('Error fetching goods details:', error.message);
    return { error: 'Failed to fetch goods details' };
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
