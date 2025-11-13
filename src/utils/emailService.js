import nodemailer from 'nodemailer';
import dotenv from 'dotenv';

dotenv.config();

// Create transporter
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.SMTP_PORT || '587'),
  secure: process.env.SMTP_SECURE === 'true', // true for 465, false for other ports
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

export const sendInvitationEmail = async (email, name, password, organizationName, adminName) => {
  try {
    const mailOptions = {
      from: `"${process.env.SMTP_FROM_NAME || 'TaskMate'}" <${process.env.SMTP_USER}>`,
      to: email,
      subject: `Welcome to ${organizationName} on TaskMate`,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            body {
              font-family: Arial, sans-serif;
              line-height: 1.6;
              color: #333;
            }
            .container {
              max-width: 600px;
              margin: 0 auto;
              padding: 20px;
              background-color: #f9f9f9;
            }
            .header {
              background-color: #25f4af;
              color: #053126;
              padding: 20px;
              text-align: center;
              border-radius: 8px 8px 0 0;
            }
            .content {
              background-color: white;
              padding: 30px;
              border-radius: 0 0 8px 8px;
            }
            .credentials {
              background-color: #f5f5f5;
              padding: 15px;
              border-radius: 4px;
              margin: 20px 0;
            }
            .button {
              display: inline-block;
              padding: 12px 24px;
              background-color: #25f4af;
              color: #053126;
              text-decoration: none;
              border-radius: 4px;
              font-weight: bold;
              margin-top: 20px;
            }
            .footer {
              text-align: center;
              margin-top: 20px;
              color: #666;
              font-size: 12px;
            }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>Welcome to TaskMate!</h1>
            </div>
            <div class="content">
              <p>Hi ${name},</p>
              <p>You've been invited by <strong>${adminName}</strong> to join <strong>${organizationName}</strong> on TaskMate.</p>
              <p>Your account has been created. Use the following credentials to log in:</p>
              
              <div class="credentials">
                <p><strong>Email:</strong> ${email}</p>
                <p><strong>Temporary Password:</strong> <code style="background-color: #fff; padding: 4px 8px; border-radius: 4px; font-family: monospace;">${password}</code></p>
              </div>
              
              <p><strong>Important:</strong> Please change your password after your first login for security.</p>
              
              <a href="${process.env.FRONTEND_URL || 'http://localhost:3000'}/login" class="button">Login to TaskMate</a>
              
              <p style="margin-top: 30px;">If you have any questions, please contact your administrator.</p>
            </div>
            <div class="footer">
              <p>This is an automated message from TaskMate. Please do not reply to this email.</p>
            </div>
          </div>
        </body>
        </html>
      `,
      text: `
        Welcome to TaskMate!
        
        Hi ${name},
        
        You've been invited by ${adminName} to join ${organizationName} on TaskMate.
        
        Your account has been created. Use the following credentials to log in:
        
        Email: ${email}
        Temporary Password: ${password}
        
        Important: Please change your password after your first login for security.
        
        Login URL: ${process.env.FRONTEND_URL || 'http://localhost:3000'}/login
        
        If you have any questions, please contact your administrator.
        
        This is an automated message from TaskMate. Please do not reply to this email.
      `,
    };

    const info = await transporter.sendMail(mailOptions);
    console.log('Email sent:', info.messageId);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('Error sending email:', error);
    throw error;
  }
};

export const sendPasswordChangedEmail = async (email, name) => {
  try {
    const mailOptions = {
      from: `"${process.env.SMTP_FROM_NAME || 'TaskMate'}" <${process.env.SMTP_USER}>`,
      to: email,
      subject: 'Your TaskMate Password Has Been Changed',
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            body {
              font-family: Arial, sans-serif;
              line-height: 1.6;
              color: #333;
            }
            .container {
              max-width: 600px;
              margin: 0 auto;
              padding: 20px;
              background-color: #f9f9f9;
            }
            .header {
              background-color: #25f4af;
              color: #053126;
              padding: 20px;
              text-align: center;
              border-radius: 8px 8px 0 0;
            }
            .content {
              background-color: white;
              padding: 30px;
              border-radius: 0 0 8px 8px;
            }
            .warning {
              background-color: #fff3cd;
              border-left: 4px solid #ffc107;
              padding: 15px;
              margin: 20px 0;
            }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>Password Changed</h1>
            </div>
            <div class="content">
              <p>Hi ${name},</p>
              <p>Your password has been successfully changed.</p>
              
              <div class="warning">
                <p><strong>Security Notice:</strong> If you did not make this change, please contact your administrator immediately.</p>
              </div>
              
              <p>If you have any questions, please contact your administrator.</p>
            </div>
          </div>
        </body>
        </html>
      `,
    };

    const info = await transporter.sendMail(mailOptions);
    console.log('Password change notification sent:', info.messageId);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('Error sending password change email:', error);
    throw error;
  }
};

