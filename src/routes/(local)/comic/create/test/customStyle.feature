Feature: Describing my own comic style

  @REQ-97-1
  Scenario: Choosing Custom shows a text area with a counter
    When I choose the "Custom" comic style on the "Create New Comic" page
    Then a required "Describe your style" text area appears below the style cards, its counter reading "0 of 500"
    And the counter follows what I type
    When I choose "Anime" again and make the comic
    Then the text area is gone, my description isn't sent, and the comic's style is "Anime" with no description

  @REQ-97-2
  Scenario: A custom style description must be 10 to 500 characters
    When I try to make a comic in the "Custom" style with a description that is empty, 9 characters, only spaces, or 501 characters
    Then the text area shows "Describe your style in at least 10 characters" (or "Keep the description to 500 characters or fewer" for 501) and no comic is made
    And a description of 10 or of 500 characters makes the comic

  @REQ-97-3
  Scenario: My style description is used for every image of the comic
    Given I made a comic from the article "https://example.com/article" in the "Custom" style, described "Soft watercolour washes with loose pencil lines"
    When I make its cover, a panel image and an inserted panel, and later a new panel image
    Then each of them is made with my description in place of a preset style, and my global instructions still follow it

  @REQ-97-4
  Scenario: A custom comic shows "Custom" and its description
    Given I made a comic from the article "https://example.com/article" in the "Custom" style, described "Soft watercolour washes with loose pencil lines"
    Then its card in my library shows the style "Custom"
    And its "Comic settings" show the style "Custom" with my description under it, which I can't edit there
