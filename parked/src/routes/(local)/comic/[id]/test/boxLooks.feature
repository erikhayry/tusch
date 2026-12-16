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

  @REQ-540-1
  Scenario: I give the captions my own light colour
    Given I made a comic with 1 panel in the "Classic Marvel" style from the article "https://example.com/article"
    When I give the captions my own colour "#FFB3C6" in Comic settings and save it
    And I read the comic on a landscape screen
    Then its captions are "#FFB3C6" square boxes with black text and a thick border

  @REQ-540-2
  Scenario: I give the speech bubbles my own dark colour
    Given I made a comic with 1 panel in the "Anime" style from the article "https://example.com/article"
    When I give the speech bubbles my own colour "#1E3A8A" in Comic settings and save it
    And I read the comic on a landscape screen
    Then its speech bubbles are "#1E3A8A" ovals with white text and a thin border

  @REQ-540-3
  Scenario: My own colour stays the same in dark mode
    Given I made a comic with 1 panel in the "Classic Marvel" style from the article "https://example.com/article"
    When I give the captions my own colour "#FFB3C6" in Comic settings and save it
    And I read the comic on a landscape screen in the dark scheme
    Then its captions are "#FFB3C6" square boxes with black text and a thick border

  @REQ-540-4
  Scenario: I go back to the look's own colour
    Given I made a comic with 1 panel in the "Classic Marvel" style from the article "https://example.com/article"
    And I gave the captions my own colour "#FFB3C6"
    When I turn off my own colour for captions in Comic settings and save it
    And I read the comic on a landscape screen
    Then its captions are yellow square boxes with a thick border

  @REQ-540-5
  Scenario: The title box and the downloaded file use my own colour
    Given I made a comic with 1 panel in the "Classic Marvel" style from the article "https://example.com/article"
    When I give the captions my own colour "#FFB3C6" in Comic settings and save it
    And I download the comic and open the file on a landscape screen
    Then its captions are "#FFB3C6" square boxes with black text and a thick border
    And the title is a black box with "#FFB3C6" text

  @REQ-540-6
  Scenario: A colour code that isn't a colour is refused
    Given I made a comic with 1 panel in the "Classic Marvel" style from the article "https://example.com/article"
    When I give the captions my own colour "pink" in Comic settings and save it
    Then I see "Enter a colour code like #FFB3C6." next to the caption colour
