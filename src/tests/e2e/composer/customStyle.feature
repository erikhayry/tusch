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
    Then its tile in my library shows the style "Custom"
    And its Cover and settings show the style "Custom" with my description under it, locked

  @REQ-602-1
  Scenario: Generate a style from a few words
    Given I choose the "Custom" comic style on the "Create New Comic" page
    When I type "moody 90s neon cyberpunk" in "Describe your style" and press "Generate style"
    Then while it works an activity card says "Generating style", and the button can't be pressed again
    And "Describe your style" then holds a longer description made from my words, which I can still edit
    And the "Custom" card shows an example picture at 4:3 in place of its empty frame, which a screen reader skips
    And the button now reads "Generate again"

  @REQ-602-2
  Scenario: Generating needs a few words first
    Given I choose the "Custom" comic style on the "Create New Comic" page
    When I press "Generate style" with "Describe your style" empty or only spaces
    Then the text area shows "Write a few words about the style first", nothing is sent, and the frame stays empty

  @REQ-602-3
  Scenario: Generate again replaces the description and the picture
    Given I generated a style from "moody 90s neon cyberpunk"
    When I change the description to "pastel underwater fairy tale" and press "Generate again"
    Then the description is replaced by a new one made from "pastel underwater fairy tale", and the picture by a new one

  @REQ-602-4
  Scenario: A comic made after generating uses the description as I left it
    Given I generated a style from "moody 90s neon cyberpunk" and edited the description
    When I make a comic from the article "https://example.com/article"
    Then its Cover and settings show the style "Custom" with my edited description under it

  @REQ-602-5
  Scenario: A failed generation keeps what I wrote
    Given I chose the "Custom" comic style and typed "moody 90s neon cyberpunk"
    When I press "Generate style" and the AI fails
    Then I see an error, never raw JSON or "Internal Error", "Describe your style" still reads "moody 90s neon cyberpunk" and the frame stays empty
    And I can still make the comic with my own words

  @REQ-602-6
  Scenario: The description is kept when the picture can't be made
    Given I choose the "Custom" comic style on the "Create New Comic" page
    When I press "Generate style" and the description is made but the picture isn't
    Then "Describe your style" holds the new description, the frame stays empty, and I see "The example picture couldn't be made"
