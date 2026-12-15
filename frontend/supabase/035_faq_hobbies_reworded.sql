-- Rewords the chatbot's hobbies answer: researching real-world uses of AI replaces teaching children to code.

update public.faq
set answer = $$Researching how AI can be applied to real-world problems, joining hackathons to turn an idea into a working product in a few days, and studying other people's projects to see what makes their MVP and unique selling point work. Vincent enjoys seeing how ideas become things people actually use.$$
where question = $$What does Vincent do outside coding? Any hobbies or interests?$$;
