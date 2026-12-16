Feature: Upload my own image

  @REQ-584-1
  Scenario Outline: An uploaded image fills the shape it has
    Given I made a comic from the article "https://example.com/article"
    When I open panel 1 and upload a <width> by <height> PNG image
    Then panel 1 shows my image captioned "<caption>", described by the panel's scene, also after a reload

    Examples:
      | width | height | caption   |
      | 300   | 400    | Portrait  |
      | 400   | 300    | Landscape |
      | 400   | 400    | Landscape |

  @REQ-584-2
  Scenario: An uploaded image replaces the panel's image and the old one can be restored
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I open panel 1 and upload a PNG image
    Then panel 1 shows my image and offers "Restore previous image"
    When I restore the previous image
    Then the generated image is back, and the file of my image is deleted

  @REQ-584-3
  Scenario: The other shape can be made from an uploaded image
    Given I made a comic in "Portrait and landscape" format from the article "https://example.com/article"
    When I open panel 1 and upload a 300 by 400 PNG image
    Then it offers "Create landscape image"

  @REQ-584-4
  Scenario: Dialogue heads don't come from the replaced image
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I open panel 1 and upload a PNG image
    Then no head next to its lines is a crop of the replaced image

  @REQ-584-5
  Scenario: Uploading needs no API key and sends nothing to the server
    Given I made a comic from the article "https://example.com/article"
    When I open panel 1 and upload a PNG image
    Then panel 1 shows my image, and no request was sent to the server

  @REQ-584-6
  Scenario: A large image is scaled down before it is stored
    Given I made a comic from the article "https://example.com/article"
    When I open panel 1 and upload a 6000 by 4000 PNG image
    Then the stored landscape image is 1536 by 1024

  @REQ-584-7
  Scenario Outline: A file that is not a usable image is refused
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I open panel 1 and upload <file> as its image
    Then I am asked to choose a PNG, JPEG or WebP image
    And panel 1 still has its generated image and nothing to restore

    Examples:
      | file               |
      | a text file        |
      | a corrupt PNG file |

  @REQ-584-8
  Scenario: An uploaded cover replaces the cover and the old one can be restored
    Given I made a comic from the article "https://example.com/article"
    When I upload a 300 by 400 PNG image as the cover
    Then the comic page shows my image as the portrait cover, described by the comic's title
    When I restore the previous cover
    Then the comic page shows the cover it had before, with all its variants

  @REQ-584-9
  Scenario: The reader shows uploaded images
    Given I made a comic from the article "https://example.com/article"
    And I uploaded a PNG image as the cover and as panel 1's image
    When I read the comic
    Then the cover and panel 1 show my images
