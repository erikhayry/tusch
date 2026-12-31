Feature: Talking to the AI in a kids comic

  A kids comic's cover and panels fit the screen whatever the child asked the AI for
  (REQ-040, no view scrolls sideways at 320 px).

  Background:
    Given a grown-up set up the OpenAI key and models in Settings

  @REQ-1093-1
  Scenario Outline: A long word to the AI doesn't widen the page
    Given I started a kids comic and drew its <picture>
    When I ask the AI for a word of 140 letters on a <width> px wide screen
    Then the page shows the whole word, on more than one line
    And both pictures fit the screen, and the page doesn't scroll sideways

    Examples:
      | picture | width |
      | cover   | 320   |
      | cover   | 768   |
      | panel 1 | 320   |
      | panel 1 | 768   |
