Feature: The look of captions and speech bubbles

  @REQ-498-1
  Scenario: A new comic starts with its style's look
    Given I made a comic with 1 panel in the "Noir" style from the article "https://example.com/article"
    When I open the comic page
    Then Comic settings shows "Noir" as the look of captions and of speech bubbles

  @REQ-498-2
  Scenario: I give the captions another style's look
    Given I made a comic with 1 panel in the "Manga" style from the article "https://example.com/article"
    When I choose the "Noir" look for captions in Comic settings and save it
    And I read the comic on a landscape screen
    Then its captions are dark boxes with light text and no border
    And its speech bubbles are white ovals with a thick border

  @REQ-498-3
  Scenario: I give the speech bubbles another style's look
    Given I made a comic with 1 panel in the "Anime" style from the article "https://example.com/article"
    When I choose the "Pop art" look for speech bubbles in Comic settings and save it
    And I read the comic on a landscape screen
    Then its speech bubbles are white ovals, thick border, bold capitals
    And its captions are white square boxes with a thin border

  @REQ-498-4
  Scenario: The chosen look is kept after a reload
    Given I made a comic with 1 panel in the "Manga" style from the article "https://example.com/article"
    When I choose the "Noir" look for captions in Comic settings and save it
    And I reload the page
    Then Comic settings shows "Noir" as the look of captions and "Manga" as the look of speech bubbles

  @REQ-498-5
  Scenario: The title box follows the chosen caption look
    Given I made a comic with 1 panel in the "Manga" style from the article "https://example.com/article"
    When I choose the "Noir" look for captions in Comic settings and save it
    And I read the comic on a landscape screen
    Then the title is a light box with dark text

  @REQ-498-6
  Scenario: The downloaded file follows the chosen looks
    Given I made a comic with 1 panel in the "Manga" style from the article "https://example.com/article"
    When I choose the "Noir" look for captions in Comic settings and save it
    And I download the comic and open the file on a landscape screen
    Then its captions are dark boxes with light text and no border
    And its speech bubbles are white ovals with a thick border
