Feature: New comic dresses for the style

  @REQ-822-1
  Scenario Outline: Picking a style with a look of its own dresses the dialog
    When I choose the "<style>" comic style on the "Create New Comic" page
    Then "New comic" and "Create comic" are written in "<font>", and the dialog wears the "<style>" look

    Examples:
      | style                 | font          |
      | Manga                 | Reggae One    |
      | Noir                  | Special Elite |
      | Pop art               | Bangers       |
      | Watercolour storybook | Caveat Brush  |
      | Newspaper strip       | Abril Fatface |

  @REQ-822-2
  Scenario Outline: Every other style keeps the neutral look
    When I choose the "<style>" comic style on the "Create New Comic" page
    Then the dialog has the neutral look, with nobody peeking over its edge

    Examples:
      | style   |
      | Webtoon |
      | Custom  |

  @REQ-822-3
  Scenario: Blot says a line that fits the style, which a screen reader never hears
    When I choose the "Noir" comic style on the "Create New Comic" page
    Then Blot peeks over the top bar's edge and says "It was raining. It always is."
    And a screen reader hears neither Blot nor the line
    And in Swedish Blot says "Det regnade. Det gör det alltid."

  @REQ-822-4
  Scenario: The arrow keys change the look, and nothing I did is lost
    Given I typed "A fox finds a lighthouse" in "Source" on the "Create New Comic" page
    When I move to the "Manga" style and press the right arrow
    Then the dialog wears the "Noir" look
    And focus is on the "Noir" style, and "Source" still holds "A fox finds a lighthouse"

  @REQ-822-5
  Scenario: With reduced motion the look changes with no sweep of colour
    Given my system asks for reduced motion
    When I choose the "Pop art" comic style on the "Create New Comic" page
    Then the dialog wears the "Pop art" look, and nothing sweeps across it

  @REQ-822-7
  Scenario: The kids form keeps its own look
    When I choose the "Manga" comic style on the "Create New Comic" page
    And I switch the dialog to "Kids comic"
    Then the dialog has the neutral look, with nobody peeking over its edge
    And back on "Full comic" the dialog wears the "Manga" look

  @REQ-822-8
  Scenario Outline: A dressed dialog passes the accessibility check
    When I choose the "<style>" comic style on the "Create New Comic" page
    Then the dialog has no accessibility violations

    Examples:
      | style                 |
      | Manga                 |
      | Noir                  |
      | Pop art               |
      | Watercolour storybook |
      | Newspaper strip       |
