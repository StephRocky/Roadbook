CREATE INDEX mail_due ON mail(due) WHERE sent IS NULL;
CREATE INDEX by_card_date ON orders(issued);
CREATE INDEX send_window ON sends(at);
