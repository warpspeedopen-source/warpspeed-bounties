import re
from html import escape
from typing import Dict, Any

# Fix for XSS vulnerability in email content rendering
def sanitize_email_content(content: str) -> str:
    """Sanitize email content to prevent XSS attacks"""
    # Escape HTML special characters
    escaped = escape(content)
    # Remove potentially dangerous JavaScript patterns
    escaped = re.sub(r'<script[^>]*>.*?</script>', '', escaped, flags=re.IGNORECASE)
    escaped = re.sub(r'javascript:', '', escaped, flags=re.IGNORECASE)
    escaped = re.sub(r'on\w+\s*=', '', escaped, flags=re.IGNORECASE)
    return escaped

def get_thread_messages(thread_id: str) -> Dict[str, Any]:
    """Get messages for a specific thread with XSS protection"""
    # Get messages from database (simulated)
    messages = get_messages_from_db(thread_id)
    
    # Sanitize all message content
    for message in messages:
        message['content'] = sanitize_email_content(message['content'])
        message['subject'] = escape(message['subject'])
    
    return {
        'thread_id': thread_id,
        'messages': messages
    }

# Additional security headers for API response
SECURITY_HEADERS = {
    'Content-Security-Policy': "default-src 'self'; script-src 'none'",
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY'
}