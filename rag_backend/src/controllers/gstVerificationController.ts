// src/controllers/gstVerificationController.ts
import { Request, Response } from 'express';
import {
  initializeGSTSession,
  verifyCaptchaAndFetchDetails,
} from '../services/gstVerificationService';

/**
 * Start GST verification - initialize session and get captcha
 * POST /api/gst/verify/start
 */
export const startGSTVerification = async (req: Request, res: Response) => {
  try {
    const result = await initializeGSTSession();
    return res.status(200).json({
      success: true,
      sessionId: result.sessionId,
      captchaB64: result.captchaB64,
      captchaUrl: result.captchaUrl,
    });
  } catch (error: any) {
    console.error('GST verification start error:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'We couldn\'t start GST verification.',
    });
  }
};

/**
 * Verify captcha and fetch GST details
 * POST /api/gst/verify/captcha
 * Body: { sessionId, gstin, captcha }
 */
export const verifyCaptcha = async (req: Request, res: Response) => {
  try {
    const { sessionId, gstin, captcha } = req.body;

    if (!sessionId || !gstin || !captcha) {
      return res.status(400).json({
        success: false,
        error: 'Please enter the GSTIN and the captcha.',
      });
    }

    const result = await verifyCaptchaAndFetchDetails(sessionId, gstin, captcha);

    if (!result.success) {
      // If invalid captcha, return new captcha with 422
      if (result.errorCode === 'INVALID_CAPTCHA') {
        return res.status(422).json({
          success: false,
          error: 'invalid_captcha',
          message: result.error,
          captchaB64: result.data?.captchaB64,
          captchaUrl: result.data?.captchaUrl,
        });
      }

      return res.status(400).json({
        success: false,
        error: result.error || 'Verification didn\'t go through.',
        errorCode: result.errorCode,
      });
    }

    return res.status(200).json({
      success: true,
      data: result.data,
    });
  } catch (error: any) {
    console.error('Captcha verification error:', error);
    return res.status(500).json({
      success: false,
      error: error.message || "We couldn't check the captcha. Please try again.",
    });
  }
};
