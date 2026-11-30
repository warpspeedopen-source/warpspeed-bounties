import unittest
from api.v1.threads.messages import sanitize_email_content

class TestEmailSecurity(unittest.TestCase):
    def test_sanitize_email_content(self):
        # Test XSS payload
        malicious_content = '<script>alert("XSS")</script>Hello<script>alert("XSS2")</script>'
        sanitized = sanitize_email_content(malicious_content)
        self.assertNotIn('<script>', sanitized)
        self.assertNotIn('alert(', sanitized)
        
        # Test legitimate content
        normal_content = 'Hello, this is a normal message.'
        sanitized = sanitize_email_content(normal_content)
        self.assertEqual(sanitized, normal_content)
        
        # Test JavaScript injection
        js_content = 'Hello<script>alert("XSS");</script>World'
        sanitized = sanitize_email_content(js_content)
        self.assertNotIn('alert(', sanitized)
        self.assertIn('HelloWorld', sanitized)

if __name__ == '__main__':
    unittest.main()