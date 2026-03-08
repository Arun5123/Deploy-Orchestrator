# Email Alert System

## Overview
The platform automatically sends email notifications when applications exceed configured resource thresholds, enabling proactive monitoring and quick response to performance issues.

## Alert Types

### 1. **Resource Threshold Alerts**
Triggered when application metrics exceed configured limits:

| Alert Type | Condition | Threshold (Default) |
|------------|-----------|-------------------|
| High CPU | CPU usage exceeds threshold | 85% |
| High Memory | Memory usage exceeds threshold | 700 MB |
| Critical Load | Auto-recovery triggered | CPU ≥ 95% OR Memory ≥ 750 MB |

### 2. **Alert Lifecycle**

```
Metric Generated (every 5s)
         ↓
    Check Thresholds
         ↓
    Threshold Exceeded?
       /            \
     YES            NO
      ↓              ↓
Send Email      Continue Monitoring
      ↓
Record Alert Event
```

## Configuration

### Environment Variables
Add to your `.env` file (see `.env.example`):

```bash
EMAIL_ALERTS_ENABLED=true
ALERT_CPU_THRESHOLD=85
ALERT_MEMORY_THRESHOLD=700

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASSWORD=your-app-password
SMTP_SECURE=false
ALERT_EMAIL_FROM=alerts@yourapp.com
ALERT_EMAIL_TO=admin@yourapp.com
```

### SMTP Configuration

#### Gmail Setup
1. Enable 2-Factor Authentication on your Google account
2. Generate an App Password at https://myaccount.google.com/apppasswords
3. Use the generated 16-character password as `SMTP_PASSWORD`
4. Set `SMTP_HOST=smtp.gmail.com` and `SMTP_PORT=587`

#### SendGrid Setup
1. Create API key from SendGrid dashboard
2. Use `apikey` as username and your API key as password
3. Set `SMTP_HOST=smtp.sendgrid.net` and `SMTP_PORT=587`

#### AWS SES Setup
1. Verify sender email and get credentials
2. Set `SMTP_HOST=email-smtp.{region}.amazonaws.com`
3. Use IAM credentials as username/password

#### Custom SMTP
Configure for your mail provider:
- Obtain SMTP host, port, username, and password
- Verify sender email address is authorized
- Test connection before deploying to production

## Alert Details

### Alert Email Structure

**Subject**: `[ALERT] Application {APP_NAME} - Resource Threshold Exceeded`

**Body**:
```
Application: {APP_NAME}
Alert Type: {CPU | Memory}
Current Value: {VALUE}
Threshold: {THRESHOLD}
Time: {TIMESTAMP}

Auto-Recovery Status: {TRIGGERED | NOT TRIGGERED}

---
Dashboard: {DASHBOARD_LINK}
```

### Auto-Recovery Email
When auto-recovery is triggered:
```
[CRITICAL ALERT] Application {APP_NAME} - Auto-Recovery Triggered

CPU: {CPU}% (Threshold: 95%)
Memory: {MEMORY}MB (Threshold: 750MB)

Actions Taken:
- Previous deployment logs backed up
- Critical error log appended
- System initiated automatic restart
- Load balancer updated

Last Stable Deployment #{ID} is now active.

Check Logs: {LOGS_LINK}
```

## Monitoring & Response

### Real-Time Monitoring
- Metrics checked every 5 seconds
- Alerts sent immediately upon threshold breach
- Email delivery typically within 1-2 seconds

### Alert Frequency
- **Default**: One alert per threshold breach event
- **Rate Limiting**: Implement in future versions to prevent alert flooding
- **Digest Mode**: Upcoming feature for hourly/daily summaries

## Support Contact Form

The platform includes a **Support** button in the application header:

1. **Click Support Button**: Opens contact modal
2. **Compose Message**: Type your message/issue
3. **Submit**: Message sent to `ALERT_EMAIL_TO` address
4. **Confirmation**: Toast notification confirms delivery

### Support Message Format

**Email Subject**: `[SUPPORT] New Message from {USER_IP}`

**Email Body**:
```
New support message from user:

Message:
{USER_MESSAGE}

Timestamp: {ISO_8601_TIME}
User IP: {IP_ADDRESS}

---
Dashboard: {APP_URL}
```

## Troubleshooting

### Emails Not Sending

**Check Configuration:**
```bash
# Verify SMTP credentials
echo $SMTP_HOST
echo $SMTP_PORT
echo $SMTP_USER
```

**Common Issues:**
1. **Invalid credentials**: Verify SMTP_USER and SMTP_PASSWORD
2. **Blocked port**: Ensure port 587 or 465 is not firewalled
3. **Sender not authorized**: Verify ALERT_EMAIL_FROM is registered with provider
4. **TLS/SSL mismatch**: SMTP_SECURE should match port (false for 587, true for 465)

### Alert Not Triggering

1. **Verify thresholds** in `.env`:
   ```bash
   ALERT_CPU_THRESHOLD=85
   ALERT_MEMORY_THRESHOLD=700
   ```

2. **Check if alerts enabled**:
   ```bash
   EMAIL_ALERTS_ENABLED=true
   ```

3. **Monitor logs** for errors:
   ```
   [Email-Service] Error sending alert: ...
   ```

4. **Test SMTP connection**:
   Use online SMTP tester or telnet to verify connectivity

## Best Practices

### Alert Management
1. **Set realistic thresholds**: Don't set too low (alert fatigue)
2. **Monitor alert trends**: High alerts may indicate capacity issues
3. **Configure escalation**: Add secondary recipients for critical alerts
4. **Document runbooks**: Create incident response procedures for each alert type

### Email Configuration
1. **Use app-specific passwords**: Never use your main account password
2. **Rotate credentials**: Change SMTP passwords regularly
3. **Enable audit logging**: Track which alerts were sent
4. **Test before production**: Verify SMTP setup with test deployment

### Recipient Management
1. **Use distribution lists**: Send to team email for routing
2. **Include on-call rotation**: Update recipient list based on schedule
3. **Filter rules**: Set up email rules to organize alerts by priority

## API Integration

Alerts are triggered in `server/routes.ts` → `generateMockMetrics()`:

```typescript
if (cpu >= ALERT_CPU_THRESHOLD || memory >= ALERT_MEMORY_THRESHOLD) {
  // Send email alert using nodemailer
  await sendAlertEmail({
    applicationId: app.id,
    applicationName: app.name,
    alertType: cpu >= ALERT_CPU_THRESHOLD ? 'CPU' : 'Memory',
    currentValue: cpu >= ALERT_CPU_THRESHOLD ? cpu : memory,
    threshold: cpu >= ALERT_CPU_THRESHOLD ? ALERT_CPU_THRESHOLD : ALERT_MEMORY_THRESHOLD
  });
}
```

## Support Contact Integration

Frontend support button in `client/src/App.tsx` triggers:

```typescript
POST /api/support/contact
Body: {
  message: string,
  userAgent: string,
  timestamp: ISO8601
}
```

Response sends email to `ALERT_EMAIL_TO` with support message.

## Future Enhancements

- [ ] SMS alerts for critical conditions
- [ ] Slack integration for team notifications
- [ ] PagerDuty integration for on-call routing
- [ ] Alert aggregation and deduplication
- [ ] Custom alert templates
- [ ] Webhook support for custom integrations
- [ ] Alert history and analytics dashboard
