import transporter from "../config/mail.js";

const isPlaceholder = (val) =>
  !val || val.startsWith("your_") || val === "YOUR_EMAIL";

export const sendOtpEmail = async (email, otp) => {
  const subject = "Email Verification OTP";
  const text = `Your OTP is : ${otp}`;

  if (isPlaceholder(process.env.GMAIL_USER) || isPlaceholder(process.env.GMAIL_APP_PASS)) {
    if (process.env.NODE_ENV !== "production") {
      console.log(`[Email Service - DEV] OTP for ${email}: ${otp}`);
      return;
    }
    throw new Error("GMAIL_USER and GMAIL_APP_PASS must be configured in .env");
  }

  await transporter.sendMail({
    from: `"UrbanEnclaves" <${process.env.GMAIL_USER}>`,
    to: email,
    subject,
    text,
  });
};
