Feature: A panel that draws itself

  While a panel's image is made, the panel looks like someone is drawing it, and the new image is
  inked, coloured and lands with a sound effect (#824). It never holds the image back.

  @REQ-824-1
  Scenario Outline: A panel being drawn shows a pencil sketch over a moving background
    Given I made a comic with 1 panel in the "<style>" style from the article "https://example.com/article"
    When I redraw panel 1 while the AI is still working
    Then panel 1 shows a pencil sketch over moving <background>, with "Drawing" and the time on it

    Examples:
      | style   | background   |
      | Manga   | speed lines  |
      | Pop art | dots         |
      | Noir    | light        |

  @REQ-824-2
  Scenario Outline: The new image is inked, coloured and lands with a sound effect
    Given I made a comic with 1 panel in the "<style>" style from the article "https://example.com/article"
    When I draw panel 1
    Then its new image is inked and then coloured, and lands with "<sound>", which screen readers don't hear
    And after a moment only the finished image is left

    Examples:
      | style   | sound   |
      | Manga   | WHOOSH! |
      | Pop art | POW!    |
      | Noir    | CLICK!  |

  @REQ-824-3
  Scenario: The effect stops when I go on working
    Given I made a comic from the article "https://example.com/article"
    When I draw panel 1 and select panel 2 as soon as the new image lands
    Then panel 1 shows its finished image at once, with no sound effect

  @REQ-824-4
  Scenario: A drawing that fails has no effect
    Given I made a comic from the article "https://example.com/article"
    When I generate a new image for panel 1 and it fails
    Then panel 1 shows its old image, and nothing was inked

  @REQ-824-5
  Scenario: With reduced motion nothing moves
    Given my system asks for reduced motion
    And I made a comic from the article "https://example.com/article"
    When I redraw panel 1 while the AI is still working
    Then panel 1 shows a pencil sketch over a still background, with "Drawing" and the time on it
    When the AI answers
    Then panel 1 shows its finished image at once, with no sound effect
